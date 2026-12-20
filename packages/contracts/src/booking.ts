import { z } from "zod";

/**
 * Booking (M4): short holds on a slot, confirmation with attendees, cancellation.
 * Only for NATIVE and DEMO temples. DEMO bookings are fictional and admit no one.
 */

/** Holds last this long; the slot's places return to availability when a hold expires. */
export const HOLD_TTL_SECONDS_DEFAULT = 600;
/** Confirmed bookings one person may have at one temple on one date. */
export const MAX_BOOKINGS_PER_USER_PER_TEMPLE_DAY = 2;

/** Client-generated key that makes a retried request safe (header `Idempotency-Key`). */
export const IdempotencyKey = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,128}$/, "8–128 characters: letters, digits, '-' or '_'");

export const AgeBand = z.enum(["CHILD", "ADULT", "SENIOR"]);
export type AgeBand = z.infer<typeof AgeBand>;

export const Attendee = z.object({
  displayName: z.string().trim().min(1).max(80),
  ageBand: AgeBand,
});
export type Attendee = z.infer<typeof Attendee>;

export const HoldStatus = z.enum(["ACTIVE", "CONSUMED", "RELEASED", "EXPIRED"]);
export type HoldStatus = z.infer<typeof HoldStatus>;

/** NO_SHOW: confirmed but nobody was admitted by the time the gates closed (M5). */
export const BookingStatus = z.enum(["CONFIRMED", "CANCELLED_BY_USER", "CANCELLED_BY_TEMPLE", "NO_SHOW"]);
export type BookingStatus = z.infer<typeof BookingStatus>;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/);

/** Where and when: shared by holds and bookings. */
export const SlotSummary = z.object({
  slotId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  localDate: z.iso.date(),
  localStart: HHMM,
  localEnd: HHMM,
  temple: z.object({
    id: z.uuid(),
    slug: z.string(),
    name: z.string(),
    bookingMode: z.enum(["NATIVE", "DEMO"]),
  }),
  darshanType: z.object({
    id: z.uuid(),
    name: z.string(),
    maxGroupSize: z.number().int(),
    /** Price per person in paise; 0 = free (ADR-047). */
    pricePaise: z.number().int(),
  }),
});
export type SlotSummary = z.infer<typeof SlotSummary>;

export const CreateHoldBody = z.object({
  slotId: z.uuid(),
  pax: z.number().int().min(1).max(20),
});
export type CreateHoldBody = z.infer<typeof CreateHoldBody>;

export const Hold = z.object({
  id: z.uuid(),
  status: HoldStatus,
  pax: z.number().int(),
  expiresAt: z.iso.datetime({ offset: true }),
  /** Seconds left when the response was produced; clients count down from this to avoid clock skew. */
  expiresInSeconds: z.number().int(),
  slot: SlotSummary,
  /** Total to pay in paise (price × people); 0 = free, confirmed with POST /bookings. Otherwise pay first (ADR-047). */
  amountPaise: z.number().int(),
});
export type Hold = z.infer<typeof Hold>;

export const ConfirmBookingBody = z.object({
  holdId: z.uuid(),
  attendees: z.array(Attendee).min(1).max(20),
});
export type ConfirmBookingBody = z.infer<typeof ConfirmBookingBody>;

export const Booking = z.object({
  ref: z.string(),
  status: BookingStatus,
  pax: z.number().int(),
  /** People admitted at the gate so far (M5). */
  admitted: z.number().int(),
  attendees: z.array(Attendee),
  slot: SlotSummary,
  createdAt: z.iso.datetime({ offset: true }),
  cancelledAt: z.iso.datetime({ offset: true }).nullable(),
  cancelReason: z.string().nullable(),
  /** Whether the owner can still cancel, and until when. */
  cancellable: z.boolean(),
  cancelBefore: z.iso.datetime({ offset: true }),
  /** Amount paid in paise; 0 for free darshan (ADR-047). */
  amountPaise: z.number().int(),
});
export type Booking = z.infer<typeof Booking>;

// Display hint only. The API rechecks the booking and slot at every operation.
export function showDemoQueue(b: Booking, now = Date.now()) {
  return (
    b.status === "CONFIRMED" &&
    b.admitted === 0 &&
    b.slot.temple.bookingMode === "DEMO" &&
    Date.parse(b.slot.endsAt) > now &&
    b.slot.localDate === new Date(now + 330 * 60000).toISOString().slice(0, 10)
  );
}

export const BookingList = z.object({ items: z.array(Booking) });
export type BookingList = z.infer<typeof BookingList>;

export const MyBookingsQuery = z.object({ when: z.enum(["upcoming", "past"]).default("upcoming") });
export type MyBookingsQuery = z.infer<typeof MyBookingsQuery>;

export const CancelBookingBody = z.object({ reason: z.string().trim().max(200).optional() });
export type CancelBookingBody = z.infer<typeof CancelBookingBody>;

/** Temple console view of bookings on a date (personal data: staff with `bookings.read` only). */
export const TempleBooking = z.object({
  ref: z.string(),
  status: BookingStatus,
  pax: z.number().int(),
  admitted: z.number().int(),
  attendees: z.array(Attendee),
  darshanTypeName: z.string(),
  localStart: HHMM,
  localEnd: HHMM,
  slotId: z.uuid(),
  createdAt: z.iso.datetime({ offset: true }),
  /** Amount paid in paise; 0 = free (ADR-047). */
  amountPaise: z.number().int(),
});
export type TempleBooking = z.infer<typeof TempleBooking>;

export const TempleBookingsQuery = z.object({
  date: z.iso.date(),
  darshanTypeId: z.uuid().optional(),
  ref: z.string().trim().toUpperCase().max(20).optional(),
});
export const TempleBookingList = z.object({
  date: z.iso.date(),
  totals: z.object({
    bookings: z.number().int(),
    confirmedPax: z.number().int(),
    admitted: z.number().int(),
  }),
  items: z.array(TempleBooking),
});
export type TempleBookingList = z.infer<typeof TempleBookingList>;

// ---------- waitlist (R2, ADR-035) ----------

/** How long a devotee has to finish booking places offered from the waitlist. */
export const WAITLIST_OFFER_SECONDS_DEFAULT = 1800;
/** Open waitlist entries one person may have at a time. */
export const MAX_OPEN_WAITLIST_ENTRIES = 3;

export const WaitlistStatus = z.enum(["WAITING", "OFFERED", "BOOKED", "EXPIRED", "CANCELLED"]);
export type WaitlistStatus = z.infer<typeof WaitlistStatus>;

export const JoinWaitlistBody = CreateHoldBody;
export type JoinWaitlistBody = z.infer<typeof JoinWaitlistBody>;

export const WaitlistEntry = z.object({
  id: z.uuid(),
  status: WaitlistStatus,
  pax: z.number().int(),
  /** 1 = next in line. Only while WAITING. */
  position: z.number().int().nullable(),
  /** Present while OFFERED: finish booking with this hold before it expires. */
  offer: z
    .object({
      holdId: z.uuid(),
      expiresAt: z.iso.datetime({ offset: true }),
      expiresInSeconds: z.number().int(),
    })
    .nullable(),
  slot: SlotSummary,
  createdAt: z.iso.datetime({ offset: true }),
});
export type WaitlistEntry = z.infer<typeof WaitlistEntry>;

export const WaitlistList = z.object({ items: z.array(WaitlistEntry) });
export type WaitlistList = z.infer<typeof WaitlistList>;

// ---------- saved family members (R4 prep) ----------

/** People saved on the account to fill in bookings quickly: a name and an age band only (no ID numbers). */
export const MAX_SAVED_ATTENDEES = 12;
export const SavedAttendee = Attendee.extend({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SavedAttendee = z.infer<typeof SavedAttendee>;
export const SavedAttendeeList = z.object({ items: z.array(SavedAttendee), max: z.number().int() });
export type SavedAttendeeList = z.infer<typeof SavedAttendeeList>;
