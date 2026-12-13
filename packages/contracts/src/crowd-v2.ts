import { z } from "zod";
import { CrowdLevel, CrowdMetric, MAX_QUEUE_LENGTH, MAX_WAIT_MINUTES, Vigilance } from "./crowd.js";
import { DataClass, provenanced } from "./provenance.js";

/**
 * Crowd intelligence v2 (R3, ADR-042): forecasts, festival-peak warnings, crowd alerts on a standard
 * four-colour vigilance scale, authorised counter devices and model monitoring. Same provenance rules as v1:
 * forecasts are FORECAST, and SIMULATED when any input was simulated.
 */

export const VIGILANCE_ORDER: Vigilance[] = ["GREEN", "YELLOW", "ORANGE", "RED"];

export const VIGILANCE_FOR_LEVEL: Record<CrowdLevel, Vigilance> = {
  LOW: "GREEN",
  MODERATE: "YELLOW",
  HIGH: "ORANGE",
  VERY_HIGH: "RED",
};

export const DEFAULT_ALERT_WAIT_MINUTES = { yellow: 45, orange: 90, red: 150 } as const;

/** Vigilance for a waiting time (minutes) against a temple's thresholds. */
export function vigilanceForWait(
  minutes: number,
  t: { yellow: number; orange: number; red: number } = DEFAULT_ALERT_WAIT_MINUTES,
): Vigilance {
  return minutes >= t.red ? "RED" : minutes >= t.orange ? "ORANGE" : minutes >= t.yellow ? "YELLOW" : "GREEN";
}

export function higherVigilance(a: Vigilance, b: Vigilance): Vigilance {
  return VIGILANCE_ORDER.indexOf(a) >= VIGILANCE_ORDER.indexOf(b) ? a : b;
}

// ---------- forecasts ----------

export const FORECAST_METHOD = "seasonal-festival-v1";
/** Days ahead the forecaster predicts. */
export const FORECAST_HORIZON_DAYS = 14;

export const FestivalRef = z.object({
  key: z.string(),
  /** Names in every website language, so cached and live views need no extra lookup. */
  names: z.object({ en: z.string(), hi: z.string(), ta: z.string(), te: z.string().optional() }),
  /** The festival is this temple's own big occasion (not only a national festival). */
  templeFestival: z.boolean(),
});
export type FestivalRef = z.infer<typeof FestivalRef>;

export const ForecastCell = z.object({
  date: z.iso.date(),
  /** Hour of the day, IST. */
  hour: z.number().int().min(0).max(23),
  /** Expected waiting minutes (middle) and an 80 % range. */
  p50: z.number().nonnegative(),
  lo: z.number().nonnegative(),
  hi: z.number().nonnegative(),
  vigilance: Vigilance,
  festival: FestivalRef.nullable(),
});
export type ForecastCell = z.infer<typeof ForecastCell>;

export const ModelSummary = z.object({
  version: z.string(),
  ranAt: z.iso.datetime({ offset: true }),
  trainingWeeks: z.number().int(),
  trainingPoints: z.number().int(),
  /** Mean absolute error of the last held-out week, in minutes; null when there was not enough history. */
  maeMinutes: z.number().nullable(),
  /** Share of held-out hours that fell inside the forecast range (target 0.8). */
  intervalCoverage: z.number().min(0).max(1).nullable(),
  festivalDaysSeen: z.number().int(),
});
export type ModelSummary = z.infer<typeof ModelSummary>;

export const CrowdForecast = z.object({
  forecast: provenanced(
    z.object({
      unit: z.literal("WAIT_MINUTES"),
      horizonDays: z.number().int(),
      cells: z.array(ForecastCell),
    }),
  ).nullable(),
  model: ModelSummary.nullable(),
});
export type CrowdForecast = z.infer<typeof CrowdForecast>;

export const ModelRunStatus = z.enum(["OK", "SKIPPED", "FAILED"]);
export const ModelRun = ModelSummary.extend({
  id: z.uuid(),
  status: ModelRunStatus,
  dataClass: DataClass.nullable(),
  note: z.string().nullable(),
  bias: z.number().nullable(),
});
export type ModelRun = z.infer<typeof ModelRun>;
export const ModelRunList = z.object({ items: z.array(ModelRun) });
export type ModelRunList = z.infer<typeof ModelRunList>;

// ---------- alerts ----------

export const CrowdAlertKind = z.enum(["CROWD_RISING", "CROWD_EASING", "FESTIVAL_PEAK", "FORECAST_PEAK"]);
export type CrowdAlertKind = z.infer<typeof CrowdAlertKind>;

export const CrowdAlertParams = z.object({
  waitMin: z.number().int().optional(),
  waitMax: z.number().int().optional(),
  level: CrowdLevel.optional(),
  /** Festival or forecast day (IST) and, for forecasts, the busiest hours. */
  date: z.iso.date().optional(),
  fromHour: z.number().int().min(0).max(23).optional(),
  toHour: z.number().int().min(0).max(23).optional(),
  festival: FestivalRef.optional(),
});
export type CrowdAlertParams = z.infer<typeof CrowdAlertParams>;

export const CrowdAlert = z.object({
  id: z.uuid(),
  kind: CrowdAlertKind,
  vigilance: Vigilance,
  /** Where the alert's evidence comes from: live readings, a forecast, or simulated demo data. */
  dataClass: DataClass,
  gate: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  params: CrowdAlertParams,
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  resolvedAt: z.iso.datetime({ offset: true }).nullable(),
  acknowledgedAt: z.iso.datetime({ offset: true }).nullable(),
  acknowledgedBy: z.string().nullable(),
});
export type CrowdAlert = z.infer<typeof CrowdAlert>;

export const PublicCrowdAlert = CrowdAlert.pick({
  id: true,
  kind: true,
  vigilance: true,
  dataClass: true,
  gate: true,
  params: true,
  startsAt: true,
  endsAt: true,
  updatedAt: true,
});
export type PublicCrowdAlert = z.infer<typeof PublicCrowdAlert>;

export const CrowdAlertList = z.object({ items: z.array(CrowdAlert) });
export type CrowdAlertList = z.infer<typeof CrowdAlertList>;

export const AlertListQuery = z.object({
  state: z.enum(["active", "recent"]).default("active"),
});
export type AlertListQuery = z.infer<typeof AlertListQuery>;

// ---------- counter devices (authorised live data) ----------

export const COUNTER_KEY_PREFIX = "mdsck_";

export const CounterKey = z.object({
  id: z.uuid(),
  name: z.string(),
  gate: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  /** First characters of the key, to tell keys apart. The key itself is never shown again. */
  keyPrefix: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  lastUsedAt: z.iso.datetime({ offset: true }).nullable(),
  revokedAt: z.iso.datetime({ offset: true }).nullable(),
});
export type CounterKey = z.infer<typeof CounterKey>;
export const CounterKeyList = z.object({ items: z.array(CounterKey) });
export type CounterKeyList = z.infer<typeof CounterKeyList>;

export const CreateCounterKeyBody = z
  .object({
    name: z.string().trim().min(2).max(80),
    /** Pin the device to one gate; omitted = it may report for the whole temple or name a gate. */
    gateId: z.uuid().optional(),
  })
  .strict();
export type CreateCounterKeyBody = z.infer<typeof CreateCounterKeyBody>;

export const CreatedCounterKey = CounterKey.extend({
  /** Shown once. Store it in the device; only its hash is kept. */
  key: z.string(),
});
export type CreatedCounterKey = z.infer<typeof CreatedCounterKey>;

export const IngestObservation = z
  .object({
    metric: CrowdMetric,
    value: z.number().int().nonnegative(),
    /** When it was counted; defaults to now. Up to 2 hours late. */
    observedAt: z.iso.datetime({ offset: true }).optional(),
    /** Only for keys not pinned to a gate. */
    gateId: z.uuid().optional(),
  })
  .strict()
  .refine((o) => o.metric !== "QUEUE_LENGTH" || o.value <= MAX_QUEUE_LENGTH, { path: ["value"] })
  .refine((o) => o.metric !== "WAIT_MINUTES" || o.value <= MAX_WAIT_MINUTES, { path: ["value"] })
  .refine((o) => o.metric !== "DENSITY_LEVEL" || (o.value >= 1 && o.value <= 4), {
    path: ["value"],
  });

export const IngestCrowdBody = z.object({ observations: z.array(IngestObservation).min(1).max(50) }).strict();
export type IngestCrowdBody = z.infer<typeof IngestCrowdBody>;
export const IngestResult = z.object({ accepted: z.number().int() });
export type IngestResult = z.infer<typeof IngestResult>;

// ---------- internal event (crowd → booking notifications) ----------

/** Outbox event raised when an alert worth a push notification is raised or escalated. */
export const CROWD_ALERT_RAISED_EVENT = "crowd.alert_raised";
export const CrowdAlertRaisedPayload = z.object({
  alertId: z.uuid(),
  templeId: z.uuid(),
  templeSlug: z.string(),
  templeName: z.string(),
  kind: z.enum(["CROWD_RISING", "FESTIVAL_PEAK", "FORECAST_PEAK"]),
  vigilance: Vigilance,
  /** Day the alert is about (IST): people booked on this day are told. */
  localDate: z.iso.date(),
  gateName: z.string().nullable(),
  festival: z
    .object({ en: z.string(), hi: z.string(), ta: z.string(), te: z.string().optional() })
    .nullable(),
  waitMin: z.number().int().nullable(),
  waitMax: z.number().int().nullable(),
  fromHour: z.number().int().nullable(),
  toHour: z.number().int().nullable(),
  demo: z.boolean(),
});
export type CrowdAlertRaisedPayload = z.infer<typeof CrowdAlertRaisedPayload>;
