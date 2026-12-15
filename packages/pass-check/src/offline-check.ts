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
