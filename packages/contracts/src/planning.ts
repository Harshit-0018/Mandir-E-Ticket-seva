import { z } from "zod";
import { StateCode } from "./catalog.js";
import { DataClass } from "./provenance.js";
import { BookingMode, SupportedLocale } from "./domain-enums.js";

/**
 * Trip planner and "best time to visit" (R3, ADR-044). Built only from what the platform knows: temple content,
 * the crowd pattern/forecast with its data class, the festival calendar and bookable slots. Distances are
 * straight-line based and every travel time is labelled approximate.
 */
const Slug = z.string().regex(/^[a-z0-9-]{1,120}$/);
const IsoDate = z.iso.date();
const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const TripPace = z.enum(["calm", "early", "relaxed"]);

export const TRIP_MAX_TEMPLES = 5;
export const TRIP_MAX_DAYS = 14;

export const TripPlanQuery = z
  .object({
    /** Comma-separated temple slugs, 1–5, in any order (the planner chooses the travel order). */
    temples: z
      .string()
      .transform((s) => [
        ...new Set(
          s
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        ),
      ])
      .pipe(z.array(Slug).min(1).max(TRIP_MAX_TEMPLES)),
    from: IsoDate,
    /** Last day available; leave out to let the planner use as many days as the trip needs. */
    to: IsoDate.optional(),
    start: ClockTime.optional(),
    end: ClockTime.optional(),
    pace: TripPace.optional(),
    party: z.coerce.number().int().min(1).max(20).optional(),
    locale: SupportedLocale.default("en"),
  })
  .refine((q) => (q.start ?? "06:00") < (q.end ?? "18:00"), {
    path: ["end"],
    message: "Finish after the start time",
  })
  .refine((q) => !q.to || q.to >= q.from, {
    message: "The end date must be on or after the start date",
    path: ["to"],
  })
  .refine((q) => !q.to || daysInclusive(q.from, q.to) <= TRIP_MAX_DAYS, {
    message: `A trip can be at most ${TRIP_MAX_DAYS} days`,
    path: ["to"],
  });
export type TripPlanQuery = z.infer<typeof TripPlanQuery>;

export function daysInclusive(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** A travel leg. `km` is the straight-line distance; road distance and time are rough estimates from it. */
export const TravelLeg = z.object({
  fromSlug: z.string(),
  fromName: z.string(),
  km: z.number().nonnegative(),
  roadKmApprox: z.number().int().nonnegative(),
  hoursApprox: z.number().nonnegative(),
  /** True when the leg is long enough that a train or flight is usually better than road. */
  long: z.boolean(),
});
export type TravelLeg = z.infer<typeof TravelLeg>;

export const CalmerHour = z.object({
  hour: z.number().int().min(0).max(23),
  /** Expected or typical wait in minutes: a range (forecast) or middle and busy value (pattern). */
  lo: z.number().nonnegative(),
  hi: z.number().nonnegative(),
});

export const CalmerHours = z.object({
  /** FORECAST: the hourly forecast for that date; PATTERN: usual waits on that weekday; NONE: no crowd data. */
  basis: z.enum(["FORECAST", "PATTERN", "NONE"]),
  sourceIds: z.array(z.string()).optional(),
  confidence: z.number().min(0).max(1).optional(),
  dataClass: DataClass.nullable(),
  asOf: z.iso.datetime().nullable(),
  hours: z.array(CalmerHour).max(3),
});
export type CalmerHours = z.infer<typeof CalmerHours>;

export const TripFestival = z.object({
  key: z.string(),
  name: z.string(),
  busy: z.boolean(),
  /** True when the festival is linked to this temple in the calendar (not only a national busy day). */
  atTemple: z.boolean(),
});
export type TripFestival = z.infer<typeof TripFestival>;

export const TripBookingSlot = z.object({
  slotId: z.uuid(),
  localStart: z.string(),
  localEnd: z.string(),
  state: z.enum(["AVAILABLE", "FILLING_FAST", "FULL"]),
});

export const TripStop = z.object({
  visit: z
    .object({
      arrive: ClockTime.nullable(),
      depart: ClockTime.nullable(),
      leaveBy: ClockTime.nullable(),
      restMinutes: z.number().int().nonnegative(),
      basis: z.enum(["SLOT", "CROWD", "OPENING", "UNKNOWN", "NO_FIT"]),
      accessibility: z.string().nullable(),
      groupTooLarge: z.boolean(),
    })
    .optional(),
  temple: z.object({
    slug: z.string(),
    name: z.string(),
    city: z.string(),
    stateCode: StateCode,
    lat: z.number(),
    lng: z.number(),
    bookingMode: BookingMode,
  }),
  /** Same-day travel from the previous stop (null for the first stop of a day after a travel day). */
  travel: TravelLeg.nullable(),
  /** Opening hours that apply on this date; empty when the temple has not published timings. */
  opening: z.array(z.object({ opens: z.string(), closes: z.string(), label: z.string() })),
  timingsKnown: z.boolean(),
  /** The temple's own note about timings (season, closures), when it has one. */
  timingsNote: z.string().nullable(),
  calmer: CalmerHours,
  festivals: z.array(TripFestival),
  booking: z.object({
    mode: BookingMode,
    /** Official booking page or website (link-out), or null. */
    officialUrl: z.string().nullable(),
    darshanType: z.string().nullable(),
    /** Bookable slots on this date (NATIVE/DEMO temples), calmer hours first. */
    slots: z.array(TripBookingSlot).max(3),
  }),
});
export type TripStop = z.infer<typeof TripStop>;

export const TripDay = z.object({
  date: IsoDate,
  weekday: z.number().int().min(0).max(6),
  /** A day spent travelling a long leg; the leg is in `travel`. */
  travel: TravelLeg.nullable(),
  stops: z.array(TripStop),
  /** The plan needed more days than the dates given. */
  beyondRequested: z.boolean(),
});
export type TripDay = z.infer<typeof TripDay>;

export const TripWarning = z.object({
  code: z.enum(["NOT_ENOUGH_DAYS", "CLOSED_MOVED", "BUSY_FESTIVAL", "LONG_JOURNEY", "DEMO_TEMPLE"]),
  temple: z.string().nullable(),
  date: IsoDate.nullable(),
  /** Festival name for BUSY_FESTIVAL. */
  detail: z.string().nullable(),
});
export type TripWarning = z.infer<typeof TripWarning>;

export const TripPlan = z.object({
  from: IsoDate,
  to: IsoDate,
  requestedTo: IsoDate.nullable(),
  days: z.array(TripDay),
  daysNeeded: z.number().int(),
  spareDays: z.number().int(),
  totalKmApprox: z.number().int(),
  warnings: z.array(TripWarning),
  /** Temples asked for that are not published (unknown slugs). */
  unknown: z.array(z.string()),
  locale: SupportedLocale,
});
export type TripPlan = z.infer<typeof TripPlan>;

export const BestTimeQuery = z.object({ locale: SupportedLocale.default("en") });

export const BestTimeToVisit = z.object({
  temple: z.object({
    slug: z.string(),
    name: z.string(),
    city: z.string(),
    stateCode: StateCode,
    bookingMode: BookingMode,
    officialWebsite: z.string().nullable(),
  }),
  timings: z.array(
    z.object({ days: z.array(z.number().int()), opens: z.string(), closes: z.string(), label: z.string() }),
  ),
  timingsNote: z.string().nullable(),
  visitingTips: z.string().nullable(),
  /** Usual waits from the crowd pattern, or null when there is no crowd history. */
  crowd: z
    .object({
      dataClass: DataClass,
      weeks: z.number().int(),
      asOf: z.iso.datetime(),
      quietest: z.array(
        z.object({ weekday: z.number().int(), hour: z.number().int(), p50: z.number(), p90: z.number() }),
      ),
      busiest: z.array(
        z.object({ weekday: z.number().int(), hour: z.number().int(), p50: z.number(), p90: z.number() }),
      ),
      /** Average usual wait per weekday (0 = Sunday), for "which day is calmest". */
      byWeekday: z.array(z.object({ weekday: z.number().int(), p50: z.number() })),
    })
    .nullable(),
  /** The calmest hours for each of the next days from the forecast, when there is one. */
  nextDays: z.array(
    z.object({
      date: IsoDate,
      hours: z.array(CalmerHour).max(3),
      festival: z.string().nullable(),
      dataClass: DataClass,
    }),
  ),
  /** Festivals at this temple in the next 12 months (very large crowds when `busy`). */
  festivals: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      startsOn: IsoDate,
      endsOn: IsoDate,
      busy: z.boolean(),
      note: z.string().nullable(),
    }),
  ),
  /** Months (1–12) with busy festivals at this temple in the next 12 months. */
  busyMonths: z.array(z.number().int().min(1).max(12)),
  locale: SupportedLocale,
  generatedAt: z.iso.datetime(),
});
export type BestTimeToVisit = z.infer<typeof BestTimeToVisit>;
