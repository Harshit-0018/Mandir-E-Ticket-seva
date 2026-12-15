import { z } from "zod";
import { WaitRange } from "./crowd.js";
import { FestivalRef } from "./crowd-v2.js";
import { DataClass } from "./provenance.js";

/**
 * Crowd outlook (ADR-051): the one simple crowd picture every client shows — website, app, console and
 * Narad ji. Built from the existing observations, forecasts and weekday × hour patterns; nothing new is
 * modelled. Every value says where it came from, and nothing simulated, forecast or historical is ever
 * presented as a live reading. Unknown stays unknown: no fallback numbers are invented.
 */

/** Five states, in this order. Colours: Green, Amber, Orange, Red, Grey — always shown with these words. */
export const OutlookLevel = z.enum(["LOW", "MODERATE", "HIGH", "VERY_HIGH", "UNKNOWN"]);
export type OutlookLevel = z.infer<typeof OutlookLevel>;
export const OUTLOOK_LEVELS = OutlookLevel.options;

/** Where the "now" value came from. */
export const OutlookSource = z.enum([
  /** A counter device or the gate check-in system measured it. */
  "OBSERVED",
  /** Temple staff reported it. */
  "STAFF_REPORTED",
  /** Worked out from a reported queue length and how fast people are let in. */
  "ESTIMATED",
  /** No fresh report: what the forecast expects for this hour. */
  "FORECAST",
  /** No fresh report and no forecast: what is usual for this weekday and hour. */
  "HISTORICAL",
  /** Demo temple: generated data, never real. */
  "SIMULATED",
  /** Nothing to go on. */
  "UNAVAILABLE",
]);
export type OutlookSource = z.infer<typeof OutlookSource>;

export const OutlookFreshness = z.enum(["FRESH", "STALE", "NONE"]);
export type OutlookFreshness = z.infer<typeof OutlookFreshness>;

export const OutlookNow = z.object({
  level: OutlookLevel,
  /** Waiting-time range in minutes; null when not known (never guessed). */
  wait: WaitRange.nullable(),
  source: OutlookSource,
  dataClass: DataClass.nullable(),
  /** When the value was observed or computed; null when unavailable. */
  asOf: z.iso.datetime({ offset: true }).nullable(),
  ageMinutes: z.number().int().nonnegative().nullable(),
  /** FRESH = a report within the temple's freshness limit; STALE = an older report; NONE = no report. */
  freshness: OutlookFreshness,
  /** The gate or zone the reading is for; null = the whole temple. */
  zone: z.string().nullable(),
});
export type OutlookNow = z.infer<typeof OutlookNow>;

export const OutlookHour = z.object({
  /** Hour of the day in the temple's time zone. */
  hour: z.number().int().min(0).max(23),
  level: OutlookLevel,
  /** Middle waiting-time estimate in minutes; null when unknown. */
  waitMinutes: z.number().nonnegative().nullable(),
  /** ACTUAL = from reports made during that hour; EXPECTED = forecast or usual pattern. */
  kind: z.enum(["ACTUAL", "EXPECTED"]),
  dataClass: DataClass.nullable(),
  /** Before the current hour. */
  past: z.boolean(),
});
export type OutlookHour = z.infer<typeof OutlookHour>;

export const OutlookWindow = z.object({
  date: z.iso.date(),
  /** "HH:MM", temple time. */
  from: z.string(),
  to: z.string(),
  level: OutlookLevel,
});
export type OutlookWindow = z.infer<typeof OutlookWindow>;

export const OutlookDay = z.object({
  date: z.iso.date(),
  weekday: z.number().int().min(0).max(6),
  /** The busiest expected level of the day (UNKNOWN when there is no forecast or pattern). */
  level: OutlookLevel,
  /** The temple's published timings say it is closed all day. */
  closed: z.boolean(),
  peakHour: z.number().int().min(0).max(23).nullable(),
  /** The quietest expected hour of the day. */
  calmHour: z.number().int().min(0).max(23).nullable(),
  festival: FestivalRef.nullable(),
  dataClass: DataClass.nullable(),
  /** Expected crowd by open hour (for today, the same as `today`). */
  hours: z.array(OutlookHour),
});
export type OutlookDay = z.infer<typeof OutlookDay>;

/** One simple, actionable sentence for devotees, as a code the clients translate. */
export const OutlookAdvice = z.enum([
  "GOOD_TIME",
  "EXPECT_WAIT",
  "GO_LATER",
  "LONG_WAIT",
  "CLOSED_NOW",
  "CLOSED_TODAY",
  "UNKNOWN",
]);
export type OutlookAdvice = z.infer<typeof OutlookAdvice>;

export const CrowdOutlook = z.object({
  timezone: z.literal("Asia/Kolkata"),
  /** Today in the temple's time zone. */
  date: z.iso.date(),
  hourNow: z.number().int().min(0).max(23),
  /** From the temple's published timings; null when it has not published them. */
  openNow: z.boolean().nullable(),
  /** Next opening ("HH:MM") today, when closed now; null otherwise. */
  opensAt: z.string().nullable(),
  now: OutlookNow,
  advice: OutlookAdvice,
  /** Calmest window still ahead today (or tomorrow, late in the day); null when unknown. */
  bestWindow: OutlookWindow.nullable(),
  /** Today's hours the temple is open (all hours with data when timings are unknown). */
  today: z.array(OutlookHour),
  /** Today and the next six days. */
  days: z.array(OutlookDay).length(7),
  festivalToday: FestivalRef.nullable(),
  /** What the hourly and daily outlook is built from. */
  basis: z.object({
    dataClass: DataClass.nullable(),
    kind: z.enum(["FORECAST", "PATTERN", "NONE"]),
    updatedAt: z.iso.datetime({ offset: true }).nullable(),
    weeks: z.number().int().nullable(),
    stale: z.boolean(),
  }),
  /** Waiting minutes at which an hour becomes Moderate / High / Very high (the temple's own thresholds). */
  thresholds: z.object({ moderate: z.number(), high: z.number(), veryHigh: z.number() }),
  freshnessMinutes: z.number().int(),
  /** Demo temple: every value is simulated. */
  demo: z.boolean(),
  generatedAt: z.iso.datetime({ offset: true }),
});
export type CrowdOutlook = z.infer<typeof CrowdOutlook>;

/** Compact form for temple cards and lists. */
export const CrowdOutlookBrief = CrowdOutlook.pick({ now: true, advice: true, bestWindow: true, demo: true });
export type CrowdOutlookBrief = z.infer<typeof CrowdOutlookBrief>;

/** The five-state scale for a waiting time against a temple's thresholds. */
export function outlookLevelForWait(
  minutes: number,
  t: { moderate: number; high: number; veryHigh: number },
): Exclude<OutlookLevel, "UNKNOWN"> {
  return minutes >= t.veryHigh
    ? "VERY_HIGH"
    : minutes >= t.high
      ? "HIGH"
      : minutes >= t.moderate
        ? "MODERATE"
        : "LOW";
}

export const OUTLOOK_RANK: Record<OutlookLevel, number> = {
  UNKNOWN: -1,
  LOW: 0,
  MODERATE: 1,
  HIGH: 2,
  VERY_HIGH: 3,
};

// ---------- "Notify me when crowd is low" (R4, ADR-054) ----------

/** One open request to be told, once, when a temple's crowd turns low today. */
export const CrowdWatch = z.object({
  templeSlug: z.string(),
  templeName: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  /** End of the day in India: the request closes by itself then. */
  expiresAt: z.iso.datetime({ offset: true }),
});
export type CrowdWatch = z.infer<typeof CrowdWatch>;
export const CrowdWatchList = z.object({ items: z.array(CrowdWatch) });
export type CrowdWatchList = z.infer<typeof CrowdWatchList>;
export const CreateCrowdWatch = z.object({ templeSlug: z.string().min(1).max(120) }).strict();
export type CreateCrowdWatch = z.infer<typeof CreateCrowdWatch>;
/** At most this many temples watched at once per account. */
export const MAX_CROWD_WATCHES = 5;

export const CROWD_LOW_EVENT = "crowd.low_for_watchers";
export const CrowdLowPayload = z.object({
  templeSlug: z.string(),
  /** Temple name per language, so each phone gets its own (English when a language is missing). */
  templeNames: z.partialRecord(z.enum(["en", "hi", "ta", "te"]), z.string()),
  userIds: z.array(z.uuid()),
  source: OutlookSource,
  waitMin: z.number().int().nullable(),
  waitMax: z.number().int().nullable(),
  demo: z.boolean(),
});
export type CrowdLowPayload = z.infer<typeof CrowdLowPayload>;
