import { z } from "zod";
import { PublicPause } from "./operations.js";

/**
 * Scheduling (M3): darshan types, weekly templates, date exceptions and the slots materialised from them.
 * All wall-clock times are India Standard Time (Asia/Kolkata, UTC+05:30, no DST); instants are UTC ISO strings.
 */
export const TEMPLE_TIME_ZONE = "Asia/Kolkata";
/** Booking modes that have darshan types, schedules and slots on this platform. */
export const SCHEDULABLE_BOOKING_MODES = ["NATIVE", "DEMO"] as const;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");
/** Like HHMM but also allows "24:00" as an end of day. */
const HHMM_END = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, "Use HH:MM (24-hour)");
const IsoDate = z.iso.date();

export const toMinutes = (hhmm: string): number => {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
};
export const fromMinutes = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// ---------- darshan types ----------

export const DarshanTypeStatus = z.enum(["DRAFT", "ACTIVE", "INACTIVE"]);
export type DarshanTypeStatus = z.infer<typeof DarshanTypeStatus>;

export const DarshanTypeInput = z.object({
  code: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and hyphens")
    .min(2)
    .max(40),
  nameEn: z.string().trim().min(2).max(80),
  nameHi: z.string().trim().min(1).max(80).optional(),
  nameTa: z.string().trim().min(1).max(80).optional(),
  nameTe: z.string().trim().min(1).max(80).optional(),
  descriptionEn: z.string().trim().max(600).optional(),
  descriptionHi: z.string().trim().max(600).optional(),
  descriptionTa: z.string().trim().max(600).optional(),
  descriptionTe: z.string().trim().max(600).optional(),
  /** Typical time from joining the queue to darshan, shown to devotees. */
  durationMinutes: z.number().int().min(5).max(600),
  maxGroupSize: z.number().int().min(1).max(20),
  /** How many days ahead slots exist (and, from M4, can be booked). Today counts as day 1. */
  bookingWindowDays: z.number().int().min(1).max(90),
  /** From M4: bookings can be cancelled up to this many minutes before the slot starts. */
  cancellationCutoffMinutes: z.number().int().min(0).max(10_080),
  sortOrder: z.number().int().min(0).max(999).default(0),
  /** Price per person in paise (₹1 = 100 paise); 0 = free. Paid darshan is allowed on demo temples only for now (ADR-047). */
  pricePaise: z.number().int().min(0).max(10_000_000).default(0),
});
export type DarshanTypeInput = z.infer<typeof DarshanTypeInput>;
export type DarshanTypeInputRaw = z.input<typeof DarshanTypeInput>;

export const DarshanType = DarshanTypeInput.extend({
  id: z.uuid(),
  templeId: z.uuid(),
  status: DarshanTypeStatus,
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type DarshanType = z.infer<typeof DarshanType>;

export const DarshanTypeStatusBody = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) });
export type DarshanTypeStatusBody = z.infer<typeof DarshanTypeStatusBody>;

// ---------- weekly templates ----------

const windowShape = {
  startTime: HHMM,
  endTime: HHMM_END,
  slotMinutes: z.number().int().min(5).max(240),
  capacity: z.number().int().min(1).max(100_000),
};

function checkWindow(
  w: { startTime: string; endTime: string; slotMinutes: number },
  ctx: z.RefinementCtx,
  path: (string | number)[] = [],
) {
  const start = toMinutes(w.startTime);
  const end = toMinutes(w.endTime);
  if (end <= start)
    ctx.addIssue({ code: "custom", path: [...path, "endTime"], message: "Must be after the start time" });
  else if (end - start < w.slotMinutes)
    ctx.addIssue({
      code: "custom",
      path: [...path, "slotMinutes"],
      message: "The window is shorter than one slot",
    });
}

export const TimeWindow = z.object(windowShape).superRefine((w, ctx) => checkWindow(w, ctx));
export type TimeWindow = z.infer<typeof TimeWindow>;

const templateShape = {
  ...windowShape,
  validFrom: IsoDate,
  validTo: IsoDate.nullable().default(null),
};
function checkTemplate(
  t: { validFrom: string; validTo: string | null; startTime: string; endTime: string; slotMinutes: number },
  ctx: z.RefinementCtx,
) {
  checkWindow(t, ctx);
  if (t.validTo && t.validTo < t.validFrom)
    ctx.addIssue({ code: "custom", path: ["validTo"], message: "Must be on or after the start date" });
}

/** Create one template per selected weekday (0 = Sunday … 6 = Saturday). */
export const CreateTemplatesBody = z
  .object({
    ...templateShape,
    weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  })
  .superRefine((t, ctx) => {
    checkTemplate(t, ctx);
    if (new Set(t.weekdays).size !== t.weekdays.length)
      ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Each day only once" });
  });
export type CreateTemplatesBody = z.infer<typeof CreateTemplatesBody>;
export type CreateTemplatesBodyRaw = z.input<typeof CreateTemplatesBody>;

export const UpdateTemplateBody = z.object(templateShape).superRefine(checkTemplate);
export type UpdateTemplateBody = z.infer<typeof UpdateTemplateBody>;

export const ScheduleTemplate = z.object({
  id: z.uuid(),
  darshanTypeId: z.uuid(),
  weekday: z.number().int().min(0).max(6),
  ...windowShape,
  validFrom: IsoDate,
  validTo: IsoDate.nullable(),
});
export type ScheduleTemplate = z.infer<typeof ScheduleTemplate>;

// ---------- date exceptions ----------

export const ExceptionKind = z.enum(["CLOSED", "CAPACITY", "CUSTOM"]);
export type ExceptionKind = z.infer<typeof ExceptionKind>;

export const ScheduleExceptionInput = z
  .object({
    date: IsoDate,
    kind: ExceptionKind,
    /** CAPACITY: percentage of normal capacity for every slot that day (e.g. 50 or 150). */
    capacityPercent: z.number().int().min(1).max(300).optional(),
    /** CUSTOM: replaces the weekly template for that day. */
    windows: z.array(TimeWindow).max(24).optional(),
    /** Shown to devotees, e.g. "Closed for Mahashivratri preparations". */
    reason: z.string().trim().min(3).max(200),
  })
  .superRefine((e, ctx) => {
    if (e.kind === "CAPACITY" && e.capacityPercent === undefined)
      ctx.addIssue({ code: "custom", path: ["capacityPercent"], message: "Required for a capacity change" });
    if (e.kind !== "CAPACITY" && e.capacityPercent !== undefined)
      ctx.addIssue({ code: "custom", path: ["capacityPercent"], message: "Only for a capacity change" });
    if (e.kind === "CUSTOM" && !e.windows?.length)
      ctx.addIssue({ code: "custom", path: ["windows"], message: "Add at least one time window" });
    if (e.kind !== "CUSTOM" && e.windows !== undefined)
      ctx.addIssue({ code: "custom", path: ["windows"], message: "Only for custom timings" });
    if (e.windows) {
      const sorted = [...e.windows].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
      for (let i = 1; i < sorted.length; i++) {
        if (toMinutes(sorted[i]!.startTime) < toMinutes(sorted[i - 1]!.endTime)) {
          ctx.addIssue({ code: "custom", path: ["windows"], message: "Time windows overlap" });
          break;
        }
      }
    }
  });
export type ScheduleExceptionInput = z.infer<typeof ScheduleExceptionInput>;

export const ScheduleException = z.object({
  id: z.uuid(),
  darshanTypeId: z.uuid(),
  date: IsoDate,
  kind: ExceptionKind,
  capacityPercent: z.number().int().nullable(),
  windows: z.array(z.object(windowShape)).nullable(),
  reason: z.string(),
});
export type ScheduleException = z.infer<typeof ScheduleException>;

// ---------- slots ----------

export const SlotStatus = z.enum(["OPEN", "CLOSED"]);
export type SlotStatus = z.infer<typeof SlotStatus>;

export const Slot = z.object({
  id: z.uuid(),
  darshanTypeId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  localDate: IsoDate,
  localStart: HHMM,
  localEnd: HHMM_END,
  capacity: z.number().int(),
  held: z.number().int(),
  booked: z.number().int(),
  status: SlotStatus,
  /** Set when a schedule change affects a slot that already has holds or bookings. */
  needsReview: z.boolean(),
  reviewReason: z.string().nullable(),
});
export type Slot = z.infer<typeof Slot>;

export const SlotList = z.object({ date: IsoDate, items: z.array(Slot) });
export type SlotList = z.infer<typeof SlotList>;

export const MaterialiseResult = z.object({
  from: IsoDate,
  to: IsoDate,
  created: z.number().int(),
  updated: z.number().int(),
  removed: z.number().int(),
  flagged: z.number().int(),
});
export type MaterialiseResult = z.infer<typeof MaterialiseResult>;

export const DarshanTypeSchedule = z.object({
  darshanType: DarshanType,
  templates: z.array(ScheduleTemplate),
  /** Exceptions from today onwards. */
  exceptions: z.array(ScheduleException),
  upcoming: z.object({
    from: IsoDate,
    to: IsoDate,
    openSlots: z.number().int(),
    needsReview: z.number().int(),
  }),
  lastChange: MaterialiseResult.nullable(),
});
export type DarshanTypeSchedule = z.infer<typeof DarshanTypeSchedule>;

export const ScheduleOverview = z.object({
  templeId: z.uuid(),
  bookingMode: z.string(),
  schedulable: z.boolean(),
  darshanTypes: z.array(DarshanType),
});
export type ScheduleOverview = z.infer<typeof ScheduleOverview>;

// ---------- public availability ----------

export const RemainingBucket = z.enum(["MANY", "FEW", "NONE"]);
export type RemainingBucket = z.infer<typeof RemainingBucket>;

/** Devotee-facing slot: exact counts stay internal; a bucket is enough to choose. */
export const AvailabilitySlot = z.object({
  slotId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  localStart: HHMM,
  localEnd: HHMM_END,
  state: z.enum(["AVAILABLE", "FILLING_FAST", "FULL"]),
  remainingBucket: RemainingBucket,
});
export type AvailabilitySlot = z.infer<typeof AvailabilitySlot>;

export const PublicDarshanType = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  durationMinutes: z.number().int(),
  maxGroupSize: z.number().int(),
  bookingWindowDays: z.number().int(),
  /** Price per person in paise; 0 = free. */
  pricePaise: z.number().int(),
});
export type PublicDarshanType = z.infer<typeof PublicDarshanType>;

export const PublicDarshanTypes = z.object({ items: z.array(PublicDarshanType) });
export type PublicDarshanTypes = z.infer<typeof PublicDarshanTypes>;

export const AvailabilityDay = z.object({
  date: IsoDate,
  state: z.enum(["AVAILABLE", "FILLING_FAST", "FULL", "CLOSED", "NO_SLOTS"]),
  /** Reason for a closure or special timings that day, written by the temple. */
  note: z.string().nullable(),
});
export type AvailabilityDay = z.infer<typeof AvailabilityDay>;

export const AvailabilityCalendar = z.object({ darshanTypeId: z.uuid(), days: z.array(AvailabilityDay) });
export type AvailabilityCalendar = z.infer<typeof AvailabilityCalendar>;

export const AvailabilityQuery = z.object({ darshanTypeId: z.uuid(), date: IsoDate });
export const DayAvailability = z.object({
  darshanTypeId: z.uuid(),
  date: IsoDate,
  note: z.string().nullable(),
  /** Bookings for this darshan type are paused right now (M6); slots are still listed for planning. */
  pause: PublicPause.nullable(),
  slots: z.array(AvailabilitySlot),
});
export type DayAvailability = z.infer<typeof DayAvailability>;

/** Remaining-capacity bucket: FEW when at most 20% (and at most 50 places) remain. */
export function remainingBucket(capacity: number, taken: number): RemainingBucket {
  const left = Math.max(0, capacity - taken);
  if (left === 0) return "NONE";
  return left <= Math.min(50, Math.ceil(capacity * 0.2)) ? "FEW" : "MANY";
}

/** One bookable slot with its temple and darshan type, for the booking page. */
export const PublicSlot = AvailabilitySlot.extend({
  endsAt: z.iso.datetime({ offset: true }),
  localDate: IsoDate,
  temple: z.object({ slug: z.string(), name: z.string(), bookingMode: z.enum(["NATIVE", "DEMO"]) }),
  darshanType: z.object({
    id: z.uuid(),
    name: z.string(),
    description: z.string().nullable(),
    durationMinutes: z.number().int(),
    maxGroupSize: z.number().int(),
    /** Price per person in paise; 0 = free (ADR-047). */
    pricePaise: z.number().int(),
  }),
});
export type PublicSlot = z.infer<typeof PublicSlot>;
