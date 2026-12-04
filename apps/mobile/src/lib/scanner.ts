import type { OfflinePack } from "@mds/contracts";
import type { QueuedAdmission, SyncProblem } from "./offline-check";
import { api } from "./session";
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

export const loadPack = (templeId: string) => store.getJson<OfflinePack>(packKey(templeId));
export const queued = async () => (await store.getJson<QueuedAdmission[]>(QUEUE)) ?? [];
export const problems = async () => (await store.getJson<SyncProblem[]>(PROBLEMS)) ?? [];
export const clearProblems = () => store.remove(PROBLEMS);

export async function downloadPack(templeId: string): Promise<OfflinePack | null> {
  const { data } = await api.GET("/v1/temples/{templeId}/check-ins/offline-pack", {
    params: { path: { templeId } },
  });
  if (data) await store.setJson(packKey(templeId), data);
  return data ?? null;
}

export async function queueAdmission(a: QueuedAdmission): Promise<void> {
  await store.setJson(QUEUE, [...(await queued()), a]);
}

/** Sends queued admissions (same idempotency keys, so a retry never admits twice). Returns how many remain. */
export async function sync(): Promise<{ sent: number; left: number }> {
  const queue = await queued();
  const left: QueuedAdmission[] = [];
  const found: SyncProblem[] = [];
  let sent = 0;
  for (const q of queue) {
    try {
      const { data, error, response } = await api.POST("/v1/temples/{templeId}/check-ins", {
        params: { path: { templeId: q.templeId }, header: { "Idempotency-Key": q.key } },
        body: { code: q.code, admit: q.admit, deviceId: "mobile-offline" },
      });
      if (data) {
        sent++;
        if (data.result !== "VALID")
          found.push({ ref: q.ref, admit: q.admit, result: data.result, message: data.message });
      } else if (response.status >= 500) left.push(q);
      else {
        sent++;
        found.push({
          ref: q.ref,
          admit: q.admit,
          result: "ERROR",
          message: (error as unknown as { detail?: string } | undefined)?.detail ?? "",
        });
      }
    } catch {
      left.push(q); // still offline
    }
  }
  await store.setJson(QUEUE, left);
  if (found.length) await store.setJson(PROBLEMS, [...(await problems()), ...found]);
  return { sent, left: left.length };
}

export {
  checkOffline,
  GATE_ROLES,
  type OfflineCheck,
  type QueuedAdmission,
  type SyncProblem,
} from "./offline-check";
