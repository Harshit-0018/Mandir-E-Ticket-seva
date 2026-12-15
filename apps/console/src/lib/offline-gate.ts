"use client";

import type { OfflinePack } from "@mds/contracts";
import { needsTomorrow } from "./late-gate";
import type { QueuedAdmission, SyncProblem } from "@mds/pass-check";
import { api } from "@/lib/api";

/**
 * Offline-tolerant gate scanning in the console (ADR-055), the browser twin of the app scanner (ADR-037).
 * The day's list (no names) and queued admissions live in this browser's localStorage; the server stays
 * authoritative and admissions are sent with their idempotency keys when the network returns.
 */
const packKey = (templeId: string) => `mds.gate.pack.${templeId}`;
const QUEUE = "mds.gate.queue";
const PROBLEMS = "mds.gate.problems";

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the scanner still works online */
  }
}

export const loadPack = (templeId: string) => read<OfflinePack>(packKey(templeId));
export const queued = () => read<QueuedAdmission[]>(QUEUE) ?? [];
export const problems = () => read<SyncProblem[]>(PROBLEMS) ?? [];
export const clearProblems = () => write(PROBLEMS, []);

/** Saves today's list for this temple (with early tomorrow late at night). Returns null without network. */
export async function downloadPack(templeId: string): Promise<OfflinePack | null> {
  try {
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
    write(packKey(templeId), pack);
    return pack;
  } catch {
    return null;
  }
}

export function queueAdmission(a: QueuedAdmission): void {
  write(QUEUE, [...queued(), a]);
}

/** A network failure, not an answer from the server. */
export function isOffline(err: unknown): boolean {
  return (typeof navigator !== "undefined" && navigator.onLine === false) || err instanceof TypeError;
}

let syncing: Promise<{ sent: number; left: number }> | null = null;

/** Sends queued admissions once at a time (same keys, so a retry never admits twice). */
export function sync(deviceId: string): Promise<{ sent: number; left: number }> {
  syncing ??= (async () => {
    const queue = queued();
    const left: QueuedAdmission[] = [];
    const found: SyncProblem[] = [];
    let sent = 0;
    for (const q of queue) {
      try {
        const { data, error, response } = await api.POST("/v1/temples/{templeId}/check-ins", {
          params: { path: { templeId: q.templeId }, header: { "Idempotency-Key": q.key } },
          body: { code: q.code, admit: q.admit, deviceId },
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
            message: (error as { detail?: string } | undefined)?.detail ?? "",
          });
        }
      } catch {
        left.push(q); // still offline
      }
    }
    // Keep admissions queued while this ran (none are added during a sync, but stay safe).
    const added = queued().filter((q) => !queue.some((x) => x.key === q.key));
    write(QUEUE, [...left, ...added]);
    if (found.length) write(PROBLEMS, [...problems(), ...found]);
    return { sent, left: left.length + added.length };
  })().finally(() => (syncing = null));
  return syncing;
}
