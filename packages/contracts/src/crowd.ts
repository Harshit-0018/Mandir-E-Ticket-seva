import { z } from "zod";
import { DataClass, provenanced } from "./provenance.js";

/**
 * Crowd intelligence v1 (M6, ADR-017, ADR-032). Every crowd value leaves the API wrapped with its data
 * class, time, sources and (when not directly observed) confidence. Simulated sources can only produce
 * SIMULATED values, and anything derived from a simulated value is SIMULATED too (enforced in the
 * database as well as in code).
 */

/** What staff (or a device) can report. DENSITY_LEVEL is 1 (low) … 4 (very high). */
export const CrowdMetric = z.enum(["QUEUE_LENGTH", "WAIT_MINUTES", "DENSITY_LEVEL"]);
export type CrowdMetric = z.infer<typeof CrowdMetric>;

export const CrowdLevel = z.enum(["LOW", "MODERATE", "HIGH", "VERY_HIGH"]);
export type CrowdLevel = z.infer<typeof CrowdLevel>;
export const CROWD_LEVELS = CrowdLevel.options;

/** Kinds of source. Only STAFF_MANUAL and SIMULATOR can be created in R1; the rest need an ADR + authorisation. */
export const DataSourceType = z.enum([
  "STAFF_MANUAL",
  "CHECKIN_SYSTEM",
  "SIMULATOR",
  "COUNTER_DEVICE",
  "PARTNER_FEED",
]);
export type DataSourceType = z.infer<typeof DataSourceType>;

export const WAIT_METHOD = "littles-law-v1";
export const LEVEL_METHOD = "queue-thresholds-v1";
export const PATTERN_METHOD = "hourly-p50-p90-v1";
export const RECOMMENDATION_METHOD = "rec-rules-v2";
/** Weeks of history behind the weekday × hour pattern. */
export const PATTERN_WEEKS = 8;
/** A pattern cell needs at least this many snapshots to be shown. */
export const PATTERN_MIN_SAMPLES = 3;
/** Snapshots older than this are not shown at all ("no recent information"). */
export const CROWD_MAX_AGE_HOURS = 6;

export const MAX_QUEUE_LENGTH = 200_000;
export const MAX_WAIT_MINUTES = 24 * 60;

const metricBounds: Record<CrowdMetric, [number, number]> = {
  QUEUE_LENGTH: [0, MAX_QUEUE_LENGTH],
  WAIT_MINUTES: [0, MAX_WAIT_MINUTES],
  DENSITY_LEVEL: [1, 4],
};

export const RecordObservationBody = z
  .object({
    /** Queue point; omit for the temple as a whole. */
    gateId: z.uuid().nullable().default(null),
    metric: CrowdMetric,
    value: z.number().int(),
    /** Defaults to now. Up to 2 hours in the past is accepted (a late report); never in the future. */
    observedAt: z.iso.datetime({ offset: true }).optional(),
    note: z.string().trim().max(280).optional(),
  })
  .superRefine((b, ctx) => {
    const [min, max] = metricBounds[b.metric];
    if (b.value < min || b.value > max) {
      ctx.addIssue({ code: "custom", path: ["value"], message: `Must be between ${min} and ${max}` });
    }
  });
export type RecordObservationBody = z.infer<typeof RecordObservationBody>;

export const Observation = z.object({
  id: z.uuid(),
  gateId: z.uuid().nullable(),
  gateName: z.string().nullable(),
  metric: CrowdMetric,
  value: z.number(),
  dataClass: DataClass,
  sourceId: z.uuid(),
  sourceType: DataSourceType,
  observedAt: z.iso.datetime({ offset: true }),
  recordedBy: z.string().nullable(),
  note: z.string().nullable(),
});
export type Observation = z.infer<typeof Observation>;

export const ObservationList = z.object({ items: z.array(Observation) });
export type ObservationList = z.infer<typeof ObservationList>;

export const WaitRange = z.object({
  min: z.number().int().nonnegative(),
  max: z.number().int().nonnegative(),
});
export type WaitRange = z.infer<typeof WaitRange>;

/**
 * The colour-coded warning scale used by India's weather and disaster services (Green / Yellow / Orange /
 * Red), applied to crowds (R3, ADR-042). Always shown with its words, never by colour alone.
 *   GREEN  — normal crowd, no action needed
 *   YELLOW — busy: be aware, expect some waiting
 *   ORANGE — very busy: be prepared, allow extra time
 *   RED    — extremely crowded: take action — consider another time or day
 */
export const Vigilance = z.enum(["GREEN", "YELLOW", "ORANGE", "RED"]);
export type Vigilance = z.infer<typeof Vigilance>;

export const ZoneCrowd = z.object({
  gateId: z.uuid().nullable(),
  /** Gate name, or null for the temple as a whole. */
  name: z.string().nullable(),
  level: provenanced(CrowdLevel).nullable(),
  wait: provenanced(WaitRange).nullable(),
  /** Warning colour from the fresh level and waiting time against the temple's thresholds; null when stale (R3). */
  vigilance: Vigilance.nullable(),
});
export type ZoneCrowd = z.infer<typeof ZoneCrowd>;

export const CurrentCrowd = z.object({
  /** Freshness threshold applied to `stale`, in minutes. */
  freshnessMinutes: z.number().int(),
  zones: z.array(ZoneCrowd),
  generatedAt: z.iso.datetime({ offset: true }),
});
export type CurrentCrowd = z.infer<typeof CurrentCrowd>;

export const PatternCell = z.object({
  /** 0 = Sunday … 6 = Saturday, IST. */
  weekday: z.number().int().min(0).max(6),
  /** Hour of the day, IST. */
  hour: z.number().int().min(0).max(23),
  p50: z.number(),
  p90: z.number(),
  n: z.number().int(),
});
export type PatternCell = z.infer<typeof PatternCell>;

export const CrowdPattern = z.object({
  /** Typical waiting minutes by weekday and hour; null when there is not enough history. */
  pattern: provenanced(
    z.object({ unit: z.literal("WAIT_MINUTES"), weeks: z.number().int(), cells: z.array(PatternCell) }),
  ).nullable(),
});
export type CrowdPattern = z.infer<typeof CrowdPattern>;

/** Why a slot is suggested, as codes the apps translate (the English `reasons` stay for API users). */
export const RecommendationReason = z.object({
  code: z.enum([
    "QUIETER",
    "MODERATE",
    "BUSIEST",
    "TYPICAL_WAIT",
    "EXPECTED_WAIT",
    "FEWER_BOOKINGS",
    "PLENTY_LEFT",
  ]),
  /** Minutes, for TYPICAL_WAIT and EXPECTED_WAIT. */
  minutes: z.number().int().optional(),
});
export type RecommendationReason = z.infer<typeof RecommendationReason>;

export const Recommendation = z.object({
  slotId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  localStart: z.string(),
  localEnd: z.string(),
  /** 0..1, higher is better. */
  score: z.number(),
  reasons: z.array(z.string()),
  reasonCodes: z.array(RecommendationReason),
});
export type Recommendation = z.infer<typeof Recommendation>;

export const RecommendationBasis = z.enum(["FORECAST", "HISTORICAL_PATTERN", "BOOKING_LOAD"]);
export type RecommendationBasis = z.infer<typeof RecommendationBasis>;

export const Recommendations = z.object({
  date: z.iso.date(),
  darshanTypeId: z.uuid(),
  method: z.string(),
  basis: RecommendationBasis.nullable(),
  /** Class of the crowd data behind the ranking (FORECAST, HISTORICAL or SIMULATED), null when only booking load was used. */
  basisDataClass: DataClass.nullable(),
  /** The date is a major festival (R3): expect larger crowds than usual whatever the time. */
  festival: z
    .object({
      key: z.string(),
      names: z.object({ en: z.string(), hi: z.string(), ta: z.string(), te: z.string().optional() }),
      templeFestival: z.boolean(),
    })
    .nullable(),
  items: z.array(Recommendation),
});
export type Recommendations = z.infer<typeof Recommendations>;

export const CrowdSettings = z
  .object({
    /** People admitted per minute when no recent check-in rate is known. */
    nominalThroughputPerMinute: z.number().positive().max(1000),
    /** Values older than this are marked stale. */
    freshnessMinutes: z.number().int().min(5).max(240),
    /** Queue length at which the level becomes MODERATE / HIGH / VERY_HIGH; null = derive no levels. */
    levelThresholds: z
      .object({
        moderate: z.number().int().positive(),
        high: z.number().int().positive(),
        veryHigh: z.number().int().positive(),
      })
      .refine((t) => t.moderate < t.high && t.high < t.veryHigh, {
        message: "Thresholds must increase: moderate < high < very high",
      })
      .nullable(),
    /**
     * Waiting minutes at which the crowd alert becomes Yellow / Orange / Red when no crowd level is known (R3).
     * Missing in settings saved before R3: the defaults apply.
     */
    alertWaitMinutes: z
      .object({
        yellow: z.number().int().positive(),
        orange: z.number().int().positive(),
        red: z.number().int().positive(),
      })
      .refine((t) => t.yellow < t.orange && t.orange < t.red, {
        message: "Thresholds must increase: yellow < orange < red",
      })
      .optional(),
  })
  .strict();
export type CrowdSettings = z.infer<typeof CrowdSettings>;

export const DEFAULT_CROWD_SETTINGS: CrowdSettings = {
  nominalThroughputPerMinute: 20,
  freshnessMinutes: 30,
  levelThresholds: null,
};

export const DataSource = z.object({
  id: z.uuid(),
  type: DataSourceType,
  name: z.string(),
  isSimulated: z.boolean(),
  status: z.enum(["ACTIVE", "DISABLED"]),
  createdAt: z.iso.datetime({ offset: true }),
});
export type DataSource = z.infer<typeof DataSource>;

export const DataSourceList = z.object({ items: z.array(DataSource) });
export type DataSourceList = z.infer<typeof DataSourceList>;

export const SimulateBody = z
  .object({
    /** Days of history to generate, ending now. */
    days: z.number().int().min(1).max(60).default(56),
  })
  .strict();
export type SimulateBody = z.infer<typeof SimulateBody>;

export const SimulateResult = z.object({ observations: z.number().int(), snapshots: z.number().int() });
export type SimulateResult = z.infer<typeof SimulateResult>;
