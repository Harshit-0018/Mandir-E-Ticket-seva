import { offlineBlock, mergeProblems, retryAdmission } from "@mds/pass-check";
import type { OfflinePack } from "@mds/contracts";
import type { QueuedAdmission as Admission, SyncProblem } from "@mds/pass-check";
import { api } from "./session";
import { inPassSession, passSession } from "./pass-session";
import { store } from "./storage";

/**
 * Offline-tolerant gate scanning (ADR-037). Online, the server decides every scan. Offline, the scanner
 * checks the pass signature against the downloaded keys and the downloaded bookings, admits locally and
 * queues each admission with its idempotency key; the queue is sent as soon as the network returns, and
 * anything the server refuses is shown to staff.
 */
const packKey = (templeId: string) => `mds.scan.pack.${templeId}`;
const QUEUE = "mds.scan.queue";
const PROBLEMS = "mds.scan.problems";
// Keep the original request body when an online admission lost its response.
export type QueuedAdmission = Admission & { deviceId?: "mobile" | "mobile-offline" };

export const loadPack = (templeId: string) => store.getJson<OfflinePack>(packKey(templeId));
// A failed read must not turn into an empty queue on the next write.
export const queued = async () => (await store.getJson<QueuedAdmission[]>(QUEUE, { strict: true })) ?? [];
export const problems = async () => (await store.getJson<SyncProblem[]>(PROBLEMS, { strict: true })) ?? [];

// AsyncStorage has no atomic read-modify-write. Serialize local changes, never network calls.
let tail = Promise.resolve();
function mutate<T>(work: () => Promise<T>): Promise<T> {
  const result = tail.then(work);
  tail = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
export const acknowledge = (issue: SyncProblem) =>
  mutate(async () =>
    store.setJson(
      PROBLEMS,
      (await problems()).filter((p) =>
        issue.key ? p.key !== issue.key : JSON.stringify(p) !== JSON.stringify(issue),
      ),
    ),
  );
export async function updateList(templeId: string, ref: string, admitted: number) {
  return inPassSession(passSession(), undefined, async () => {
    const pack = await loadPack(templeId);
    if (pack)
      await store.setJson(packKey(templeId), {
        ...pack,
        bookings: pack.bookings.map((b) =>
          b.ref === ref ? { ...b, admitted: Math.max(admitted, b.admitted) } : b,
        ),
      });
  });
}

export async function downloadPack(templeId: string): Promise<OfflinePack | null> {
  const id = passSession();
  if (!id) return null;
  const { data } = await api.GET("/v1/temples/{templeId}/check-ins/offline-pack", {
    params: { path: { templeId } },
  });
  return inPassSession<OfflinePack | null>(id, null, async () => {
    if (data) await store.setJson(packKey(templeId), data);
    return data ?? null;
  });
}

export function queueAdmission(a: QueuedAdmission, validate = false) {
  return mutate(async () => {
    const rows = await queued();
    if (validate) {
      const reason = offlineBlock(
        await loadPack(a.templeId),
        rows,
        await problems(),
        a.templeId,
        a.code,
        a.admit,
      );
      if (reason) return reason;
    }
    await store.setJson(QUEUE, [...rows, a]);
    return null;
  });
}

let syncing: Promise<{ sent: number; left: number }> | null = null;
export function sync(scope?: string) {
  syncing ??= sendBatch(scope).finally(() => {
    syncing = null;
  });
  return syncing;
}

async function sendBatch(scope?: string) {
  const queue = await mutate(queued);
  const completed = new Set<string>();
  const found: SyncProblem[] = [];
  for (const q of queue) {
    if (scope && q.templeId !== scope) continue;
    try {
      const { data, error, response } = await api.POST("/v1/temples/{templeId}/check-ins", {
        params: { path: { templeId: q.templeId }, header: { "Idempotency-Key": q.key } },
        body: { code: q.code, admit: q.admit, deviceId: q.deviceId ?? "mobile-offline" },
      });
      if (data) {
        if (data.result !== "VALID")
          found.push({
            key: q.key,
            templeId: q.templeId,
            at: q.at,
            ref: q.ref,
            admit: q.admit,
            result: data.result,
            message: data.message,
          });
      } else {
        if (retryAdmission(response.status)) continue;
        found.push({
          key: q.key,
          templeId: q.templeId,
          at: q.at,
          ref: q.ref,
          admit: q.admit,
          result: "ERROR",
          message: (error as unknown as { detail?: string } | undefined)?.detail ?? "",
        });
      }
      completed.add(q.key);
    } catch {
      // No response. Keep the original key for the next attempt.
    }
  }
  return mutate(async () => {
    const left = (await queued()).filter((q) => !completed.has(q.key));
    if (found.length) await store.setJson(PROBLEMS, mergeProblems(await problems(), found));
    if (completed.size) {
      for (const id of new Set(queue.filter((q) => completed.has(q.key)).map((q) => q.templeId))) {
        if (await loadPack(id)) await store.remove(packKey(id));
      }
      await store.setJson(QUEUE, left);
    }
    return { sent: completed.size, left: left.filter((q) => !scope || q.templeId === scope).length };
  });
}

export { checkOffline, type OfflineCheck, type SyncProblem } from "@mds/pass-check";
