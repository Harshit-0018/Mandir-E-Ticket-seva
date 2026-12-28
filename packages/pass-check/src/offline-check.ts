import { type OfflinePack, PASS_IMPLICIT_ASSERTION, type ScanResult } from "@mds/contracts";
import { verifyPass } from "./paseto.js";

export interface QueuedAdmission {
  key: string;
  templeId: string;
  code: string;
  ref: string;
  admit: number;
  at: string;
}

export interface SyncProblem {
  key?: string;
  templeId?: string;
  at?: string;
  ref: string;
  admit: number;
  result: ScanResult | "ERROR";
  message: string;
}

export interface OfflineCheck {
  result: ScanResult;
  ref: string | null;
  remaining: number;
  booking: OfflinePack["bookings"][number] | null;
}

/** Roles allowed to check passes at the gate (permission `checkin.perform`). */
export const GATE_ROLES: readonly string[] = ["temple_admin", "temple_manager", "ops_officer", "gate_staff"];

const REF = /^[0-9A-HJKMNP-TV-Z]{10}$/;

/** Decides a scan from the downloaded pack and this phone's own queued admissions. */
export function checkOffline(
  code: string,
  pack: OfflinePack,
  queue: QueuedAdmission[],
  now = Date.now(),
): OfflineCheck {
  const trimmed = code.trim();
  let ref: string;
  if (trimmed.startsWith("v4.public.")) {
    const v = verifyPass(trimmed, pack.keys, PASS_IMPLICIT_ASSERTION);
    if (!v.ok) return { result: "INVALID", ref: null, remaining: 0, booking: null };
    ref = v.claims.bid;
  } else if (REF.test(trimmed.toUpperCase())) ref = trimmed.toUpperCase();
  else return { result: "INVALID", ref: null, remaining: 0, booking: null };

  const booking = pack.bookings.find((b) => b.ref === ref) ?? null;
  // A valid pass that is not in this temple's list for the day: another temple or another day.
  if (!booking) return { result: "NOT_FOUND", ref, remaining: 0, booking: null };
  const local = queue
    .filter((q) => q.ref === ref && q.templeId === pack.templeId)
    .reduce((n, q) => n + q.admit, 0);
  const remaining = Math.max(0, booking.pax - booking.admitted - local);
  const result: ScanResult =
    booking.status === "CANCELLED_BY_USER" || booking.status === "CANCELLED_BY_TEMPLE"
      ? "CANCELLED"
      : booking.status === "NO_SHOW"
        ? "NO_SHOW"
        : now < Date.parse(booking.opensAt)
          ? "TOO_EARLY"
          : now > Date.parse(booking.closesAt)
            ? "TOO_LATE"
            : remaining === 0
              ? "ALREADY_USED"
              : "VALID";
  return { result, ref, remaining, booking };
}

// Physical handover is coordinated by the shift lead. Disconnected devices cannot see one another.
export function offlineBlock(
  pack: OfflinePack | null,
  queue: QueuedAdmission[],
  issues: SyncProblem[],
  templeId: string,
  code: string,
  count: number,
  now = Date.now(),
) {
  if (issues.some((p) => !p.templeId || p.templeId === templeId)) return "scanner.reviewFirst";
  if (!pack || pack.templeId !== templeId) return "scanner.refresh";
  const age = now - Date.parse(pack.generatedAt);
  if (!Number.isFinite(age) || age < -60000 || age >= 30 * 60000) return "scanner.refresh";
  const pending = queue.filter((q) => q.templeId === templeId).reduce((n, q) => n + q.admit, 0);
  if (pending + count > 10) return "scanner.limit";
  const check = checkOffline(code, pack, queue, now);
  if (check.result !== "VALID" || !Number.isInteger(count) || count < 1 || count > check.remaining)
    return "scanner.refresh";
  return null;
}
export function retryAdmission(status: number) {
  return status >= 500 || [401, 403, 408, 425, 429].includes(status);
}
export function mergeProblems(current: SyncProblem[], found: SyncProblem[]) {
  const keys = new Set(current.map((p) => p.key));
  return [...current, ...found.filter((p) => !p.key || !keys.has(p.key))];
}
