import { createHash, randomBytes } from "node:crypto";
import type { ErrorCode } from "@mds/contracts";

/** Crockford base32 without I, L, O, U: unambiguous when read aloud or typed. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** 10-character booking reference, ~50 bits of randomness. */
export function generateBookingRef(bytes: Buffer = randomBytes(10)): string {
  let out = "";
  for (let i = 0; i < 10; i++) out += ALPHABET[bytes[i]! % 32];
  return out;
}

/** Stable hash of a request body for idempotency (key order does not matter). */
export function requestHash(body: unknown): string {
  return createHash("sha256").update(canonicalJson(body)).digest("hex");
}

function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as Record<string, unknown>)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

export interface HoldContext {
  templeStatus: string;
  bookingMode: string;
  typeStatus: string;
  slotStatus: string;
  startsAt: Date;
  localDate: string;
  maxGroupSize: number;
  lastBookableDate: string;
  pax: number;
  now: Date;
}

export interface PolicyViolation {
  code: ErrorCode;
  status: number;
  title: string;
  detail: string;
}

/** Rules for taking a hold (LLD §3.3). Returns the first violation, or null when the hold may proceed. */
export function checkHold(c: HoldContext): PolicyViolation | null {
  if (c.templeStatus !== "ACTIVE" || c.typeStatus !== "ACTIVE")
    return {
      code: "NOT_FOUND",
      status: 404,
      title: "Slot not found",
      detail: "This slot is not available for booking.",
    };
  if (c.bookingMode !== "NATIVE" && c.bookingMode !== "DEMO")
    return {
      code: "BOOKING_MODE_NOT_SUPPORTED",
      status: 409,
      title: "Booking is not available here",
      detail: "This temple does not take bookings on Mandir Darshan Seva.",
    };
  if (c.slotStatus !== "OPEN" || c.startsAt.getTime() <= c.now.getTime())
    return {
      code: "SLOT_NOT_OPEN",
      status: 409,
      title: "Slot is not open",
      detail: "This slot has started or is closed. Choose another time.",
    };
  if (c.localDate > c.lastBookableDate)
    return {
      code: "BOOKING_WINDOW_CLOSED",
      status: 409,
      title: "Too far ahead",
      detail: "Bookings for this date have not opened yet.",
    };
  if (c.pax > c.maxGroupSize)
    return {
      code: "GROUP_TOO_LARGE",
      status: 422,
      title: "Group too large",
      detail: `At most ${c.maxGroupSize} people can book together for this darshan.`,
    };
  return null;
}

/** Last moment the owner may cancel. */
export function cancelDeadline(startsAt: Date, cutoffMinutes: number): Date {
  return new Date(startsAt.getTime() - cutoffMinutes * 60_000);
}
