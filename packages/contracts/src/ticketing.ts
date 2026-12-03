import { z } from "zod";

/**
 * Ticketing & check-in (M5). A pass is a PASETO v4.public token (Ed25519) shown as a QR code. It carries
 * no personal data — only the booking reference, party size and validity — and the server is always
 * authoritative: cancelled bookings are refused even with a valid signature.
 */

/** Gates open this many minutes before a slot starts… */
export const CHECKIN_EARLY_MINUTES = 30;
/** …and stay open this long after it ends. */
export const CHECKIN_LATE_MINUTES = 60;

export const PASS_TOKEN_PREFIX = "v4.public.";

export const BookingPass = z.object({
  ref: z.string(),
  token: z.string(),
  validFrom: z.iso.datetime({ offset: true }),
  validUntil: z.iso.datetime({ offset: true }),
  demo: z.boolean(),
});
export type BookingPass = z.infer<typeof BookingPass>;

export const ScanResult = z.enum([
  "VALID",
  "ALREADY_USED",
  "CANCELLED",
  "NO_SHOW",
  "TOO_EARLY",
  "TOO_LATE",
  "WRONG_TEMPLE",
  "INVALID",
  "NOT_FOUND",
]);
export type ScanResult = z.infer<typeof ScanResult>;

/** What the scanner read: a pass token from the QR code, or a booking reference typed by staff. */
export const ScanCode = z.string().trim().min(6).max(600);

export const VerifyScanBody = z.object({ code: ScanCode, gateId: z.uuid().optional() });
export type VerifyScanBody = z.infer<typeof VerifyScanBody>;

export const AdmitBody = z.object({
  code: ScanCode,
  admit: z.number().int().min(1).max(20),
  gateId: z.uuid().optional(),
  deviceId: z.string().trim().max(64).optional(),
});
export type AdmitBody = z.infer<typeof AdmitBody>;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/);

export const ScanBooking = z.object({
  ref: z.string(),
  status: z.string(),
  darshanTypeName: z.string(),
  localDate: z.iso.date(),
  localStart: HHMM,
  localEnd: HHMM,
  pax: z.number().int(),
  admitted: z.number().int(),
  remaining: z.number().int(),
  attendees: z.array(z.object({ displayName: z.string(), ageBand: z.string() })),
  demo: z.boolean(),
});
export type ScanBooking = z.infer<typeof ScanBooking>;

export const ScanOutcome = z.object({
  result: ScanResult,
  /** Short message for the gate screen. */
  message: z.string(),
  method: z.enum(["QR", "MANUAL"]),
  /** Present when the booking belongs to this temple. */
  booking: ScanBooking.nullable(),
  window: z
    .object({ opensAt: z.iso.datetime({ offset: true }), closesAt: z.iso.datetime({ offset: true }) })
    .nullable(),
  firstAdmittedAt: z.iso.datetime({ offset: true }).nullable(),
  /** Set on a successful admission. */
  admittedNow: z.number().int().nullable(),
});
export type ScanOutcome = z.infer<typeof ScanOutcome>;

export const GateOption = z.object({ id: z.uuid(), name: z.string(), accessible: z.boolean() });
export const GateOptions = z.object({ items: z.array(GateOption) });
export type GateOptions = z.infer<typeof GateOptions>;
