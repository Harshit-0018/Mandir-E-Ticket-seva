"use client";

import { offlineBlock, mergeProblems, retryAdmission } from "@mds/pass-check";
import type { OfflinePack } from "@mds/contracts";
import { needsTomorrow } from "./late-gate";
import type { QueuedAdmission as BaseAdmission, SyncProblem } from "@mds/pass-check";
import { api } from "@/lib/api";

/**
 * Offline-tolerant gate scanning in the console (ADR-055), the browser twin of the app scanner (ADR-037).
 * The day's list (no names) and queued admissions live in this browser's localStorage; the server stays
 * authoritative and admissions are sent with their idempotency keys when the network returns.
 */
let listGeneration = 0;
export function discardGateLists() {
  listGeneration++;
  // Do not remove unsent admissions or refusal records on shared scanners.
  const storage = window.localStorage;
  for (let i = storage.length - 1; i >= 0; i--) {
    const k = storage.key(i);
    if (k?.startsWith("mds.gate.pack.")) storage.removeItem(k);
  }
}
const packKey = (templeId: string) => `mds.gate.pack.${templeId}`;
const QUEUE = "mds.gate.queue";
const PROBLEMS = "mds.gate.problems";

type QueuedAdmission = BaseAdmission & { deviceId?: string; gateId?: string };
function read<T>(key: string): T | null {
  const raw = window.localStorage.getItem(key);
  return raw === null ? null : (JSON.parse(raw) as T);
}
function write(key: string, value: unknown) {
  window.localStorage.setItem(key, JSON.stringify(value));
}
export function loadPack(templeId: string) {
  try {
    return read<OfflinePack>(packKey(templeId));
  } catch {
    return null;
  }
}
export const queued = () => read<QueuedAdmission[]>(QUEUE) ?? [];
export const problems = () => read<SyncProblem[]>(PROBLEMS) ?? [];
export const acknowledge = (issue: SyncProblem) =>
  write(
    PROBLEMS,
    problems().filter((p) => (issue.key ? p.key !== issue.key : JSON.stringify(p) !== JSON.stringify(issue))),
  );
export function updateList(templeId: string, ref: string, admitted: number) {
  const pack = loadPack(templeId);
  if (pack)
    write(packKey(templeId), {
      ...pack,
      bookings: pack.bookings.map((b) =>
        b.ref === ref ? { ...b, admitted: Math.max(admitted, b.admitted) } : b,
      ),
    });
}
/** Saves today's list for this temple (with early tomorrow late at night). Returns null without network. */
export async function downloadPack(templeId: string): Promise<OfflinePack | null> {
  try {
    const generation = listGeneration;
    const get = (date?: string) =>
      api.GET("/v1/temples/{templeId}/check-ins/offline-pack", {
        params: { path: { templeId }, ...(date ? { query: { date } } : {}) },
      });
    const { data } = await get();
    if (!data) return null;
    let pack = data;
    if (needsTomorrow()) {
      const next = new Date(`${data.date}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      const { data: more } = await get(next.toISOString().slice(0, 10));
      if (more) {
        const refs = new Set(data.bookings.map((b) => b.ref));
        pack = { ...data, bookings: [...data.bookings, ...more.bookings.filter((b) => !refs.has(b.ref))] };
      }
    }
    if (generation !== listGeneration) return null;
    write(packKey(templeId), pack);
    return pack;
  } catch {
    return null;
  }
}

export function queueAdmission(a: QueuedAdmission) {
  const rows = queued();
  const reason = offlineBlock(loadPack(a.templeId), rows, problems(), a.templeId, a.code, a.admit);
  if (reason) return reason;
  write(QUEUE, [...rows, a]);
  return null;
}

/** A network failure, not an answer from the server. */
export function isOffline(err: unknown): boolean {
  return (typeof navigator !== "undefined" && navigator.onLine === false) || err instanceof TypeError;
}

let syncing: Promise<{ sent: number; left: number }> | null = null;

/** Sends queued admissions once at a time (same keys, so a retry never admits twice). */
export function sync(deviceId: string, scope: string): Promise<{ sent: number; left: number }> {
  syncing ??= (async () => {
    const queue = queued();
    const left: QueuedAdmission[] = [];
    const found: SyncProblem[] = [];
    let sent = 0;
    for (const q of queue) {
      if (scope && q.templeId !== scope) continue;
      try {
        const { data, error, response } = await api.POST("/v1/temples/{templeId}/check-ins", {
          params: { path: { templeId: q.templeId }, header: { "Idempotency-Key": q.key } },
          body: {
            code: q.code,
            admit: q.admit,
            deviceId: q.deviceId ?? deviceId,
            ...(q.gateId ? { gateId: q.gateId } : {}),
          },
        });
        if (data) {
          sent++;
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
        } else if (retryAdmission(response.status)) left.push(q);
        else {
          sent++;
          found.push({
            key: q.key,
            templeId: q.templeId,
            at: q.at,
            ref: q.ref,
            admit: q.admit,
            result: "ERROR",
            message: (error as { detail?: string } | undefined)?.detail ?? "",
          });
        }
      } catch {
        left.push(q); // still offline
      }
    }
    if (found.length) write(PROBLEMS, mergeProblems(problems(), found));
    const done = new Set(queue.filter((q) => q.templeId === scope && !left.includes(q)).map((q) => q.key));
    if (done.size) {
      window.localStorage.removeItem(packKey(scope));
      write(
        QUEUE,
        queued().filter((q) => !done.has(q.key)),
      );
    }
    return { sent, left: queued().filter((q) => q.templeId === scope).length };
  })().finally(() => (syncing = null));
  return syncing;
}
