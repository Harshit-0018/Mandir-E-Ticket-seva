/**
 * Crowd intelligence tables (M6, ADR-017, ADR-032). Provenance is enforced in the database:
 * - a SIMULATOR source is always `is_simulated`, and only DEMO temples may have one;
 * - an observation from a simulated source is SIMULATED, and only from one;
 * - a snapshot or hourly statistic that used any simulated source is SIMULATED.
 * `crowd_observations` is range-partitioned by month in SQL (migration 0007); Drizzle sees a plain table.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../../identity/infra/schema.js";
import { templeGates } from "../../catalog/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const dataSources = pgTable(
  "data_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    type: text("type").notNull(),
    name: text("name").notNull(),
    isSimulated: boolean("is_simulated").notNull().default(false),
    status: text("status").notNull().default("ACTIVE"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("data_sources_temple_idx").on(t.templeId),
    check(
      "data_sources_type_ck",
      sql`${t.type} in ('STAFF_MANUAL','CHECKIN_SYSTEM','SIMULATOR','COUNTER_DEVICE','PARTNER_FEED')`,
    ),
    check("data_sources_status_ck", sql`${t.status} in ('ACTIVE','DISABLED')`),
    // A simulator is simulated and nothing else is.
    check("data_sources_simulated_ck", sql`(${t.type} = 'SIMULATOR') = ${t.isSimulated}`),
    uniqueIndex("data_sources_one_kind_uq").on(t.templeId, t.type),
  ],
);

export const crowdObservations = pgTable(
  "crowd_observations",
  {
    id: uuid("id").notNull().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    gateId: uuid("gate_id").references(() => templeGates.id),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => dataSources.id),
    observedAt: ts("observed_at").notNull(),
    metric: text("metric").notNull(),
    value: doublePrecision("value").notNull(),
    dataClass: text("data_class").notNull(),
    recordedBy: uuid("recorded_by").references(() => users.id),
    note: text("note"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.id, t.observedAt] }),
    index("crowd_observations_temple_time_idx").on(t.templeId, t.observedAt),
    check(
      "crowd_observations_metric_ck",
      sql`${t.metric} in ('QUEUE_LENGTH','WAIT_MINUTES','DENSITY_LEVEL')`,
    ),
    check("crowd_observations_class_ck", sql`${t.dataClass} in ('OBSERVED','SIMULATED')`),
    check(
      "crowd_observations_value_ck",
      sql`${t.value} >= 0 and (${t.metric} <> 'DENSITY_LEVEL' or ${t.value} between 1 and 4)`,
    ),
  ],
);

export const crowdSnapshots = pgTable(
  "crowd_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    gateId: uuid("gate_id").references(() => templeGates.id),
    asOf: ts("as_of").notNull(),
    level: text("level"),
    levelClass: text("level_class"),
    levelConfidence: real("level_confidence"),
    waitMin: integer("wait_min"),
    waitMax: integer("wait_max"),
    waitClass: text("wait_class"),
    waitConfidence: real("wait_confidence"),
    sourceIds: uuid("source_ids").array().notNull(),
    method: text("method").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("crowd_snapshots_latest_idx").on(t.templeId, t.gateId, t.asOf.desc()),
    check(
      "crowd_snapshots_level_ck",
      sql`${t.level} is null or ${t.level} in ('LOW','MODERATE','HIGH','VERY_HIGH')`,
    ),
    check(
      "crowd_snapshots_level_class_ck",
      sql`(${t.level} is null) = (${t.levelClass} is null) and (${t.levelClass} is null or ${t.levelClass} in ('OBSERVED','ESTIMATED','SIMULATED'))`,
    ),
    check(
      "crowd_snapshots_wait_ck",
      sql`(${t.waitMin} is null) = (${t.waitClass} is null) and (${t.waitMin} is null) = (${t.waitMax} is null) and (${t.waitMin} is null or (${t.waitMin} >= 0 and ${t.waitMax} >= ${t.waitMin})) and (${t.waitClass} is null or ${t.waitClass} in ('OBSERVED','ESTIMATED','SIMULATED'))`,
    ),
    check("crowd_snapshots_something_ck", sql`${t.level} is not null or ${t.waitMin} is not null`),
    check("crowd_snapshots_sources_ck", sql`cardinality(${t.sourceIds}) > 0`),
  ],
);

export const crowdHourlyStats = pgTable(
  "crowd_hourly_stats",
  {
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    weekday: smallint("weekday").notNull(),
    hour: smallint("hour").notNull(),
    p50: doublePrecision("p50").notNull(),
    p90: doublePrecision("p90").notNull(),
    n: integer("n").notNull(),
    dataClass: text("data_class").notNull(),
    sourceIds: uuid("source_ids").array().notNull(),
    windowStart: ts("window_start").notNull(),
    windowEnd: ts("window_end").notNull(),
    computedAt: ts("computed_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.templeId, t.weekday, t.hour] }),
    check("crowd_hourly_stats_cell_ck", sql`${t.weekday} between 0 and 6 and ${t.hour} between 0 and 23`),
    check("crowd_hourly_stats_class_ck", sql`${t.dataClass} in ('HISTORICAL','SIMULATED')`),
    check("crowd_hourly_stats_n_ck", sql`${t.n} > 0 and ${t.p90} >= ${t.p50} and ${t.p50} >= 0`),
  ],
);

export const crowdSettings = pgTable("crowd_settings", {
  templeId: uuid("temple_id")
    .primaryKey()
    .references(() => temples.id),
  settings: jsonb("settings").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

// ---------- R3 crowd intelligence v2 (ADR-042) ----------

/**
 * Hourly forecasts written by the Python forecaster (ADR-018) for the next days, temple-wide. Replaced as a
 * whole for a temple on every run. FORECAST, or SIMULATED when any input source is simulated (trigger).
 */
export const crowdForecasts = pgTable(
  "crowd_forecasts",
  {
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    localDate: text("local_date").notNull(),
    hour: smallint("hour").notNull(),
    p50: doublePrecision("p50").notNull(),
    lo: doublePrecision("lo").notNull(),
    hi: doublePrecision("hi").notNull(),
    festivalKey: text("festival_key"),
    festivalFactor: doublePrecision("festival_factor").notNull().default(1),
    dataClass: text("data_class").notNull(),
    sourceIds: uuid("source_ids").array().notNull(),
    modelVersion: text("model_version").notNull(),
    runId: uuid("run_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.templeId, t.localDate, t.hour] }),
    check("crowd_forecasts_hour_ck", sql`${t.hour} between 0 and 23`),
    check("crowd_forecasts_date_ck", sql`${t.localDate} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check("crowd_forecasts_range_ck", sql`${t.lo} >= 0 and ${t.lo} <= ${t.p50} and ${t.p50} <= ${t.hi}`),
    check("crowd_forecasts_class_ck", sql`${t.dataClass} in ('FORECAST','SIMULATED')`),
    check("crowd_forecasts_sources_ck", sql`cardinality(${t.sourceIds}) > 0`),
    check("crowd_forecasts_factor_ck", sql`${t.festivalFactor} between 0.5 and 5`),
  ],
);

/** One row per forecaster run and temple: what it learned from and how accurate it was (model monitoring). */
export const crowdModelRuns = pgTable(
  "crowd_model_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    modelVersion: text("model_version").notNull(),
    status: text("status").notNull(),
    startedAt: ts("started_at").notNull(),
    finishedAt: ts("finished_at").notNull(),
    trainingWeeks: integer("training_weeks").notNull().default(0),
    trainingPoints: integer("training_points").notNull().default(0),
    festivalDaysSeen: integer("festival_days_seen").notNull().default(0),
    horizonDays: integer("horizon_days").notNull().default(0),
    maeMinutes: doublePrecision("mae_minutes"),
    intervalCoverage: doublePrecision("interval_coverage"),
    bias: doublePrecision("bias"),
    dataClass: text("data_class"),
    note: text("note"),
  },
  (t) => [
    index("crowd_model_runs_temple_idx").on(t.templeId, t.finishedAt.desc()),
    check("crowd_model_runs_status_ck", sql`${t.status} in ('OK','SKIPPED','FAILED')`),
    check(
      "crowd_model_runs_class_ck",
      sql`${t.dataClass} is null or ${t.dataClass} in ('FORECAST','SIMULATED')`,
    ),
    check(
      "crowd_model_runs_coverage_ck",
      sql`${t.intervalCoverage} is null or ${t.intervalCoverage} between 0 and 1`,
    ),
  ],
);

/**
 * Crowd alerts on the four-colour vigilance scale (Green/Yellow/Orange/Red). One alert of a kind per temple
 * and gate is open at a time; it escalates in place and is resolved, never deleted (the record stays).
 */
export const crowdAlerts = pgTable(
  "crowd_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    gateId: uuid("gate_id").references(() => templeGates.id),
    kind: text("kind").notNull(),
    vigilance: text("vigilance").notNull(),
    dataClass: text("data_class").notNull(),
    params: jsonb("params").notNull().default({}),
    /** Identifies what the alert is about, e.g. "diwali-2027" or a date, so it is raised once. */
    subject: text("subject").notNull().default(""),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    resolvedAt: ts("resolved_at"),
    acknowledgedAt: ts("acknowledged_at"),
    acknowledgedBy: uuid("acknowledged_by").references(() => users.id),
    notifiedAt: ts("notified_at"),
  },
  (t) => [
    index("crowd_alerts_temple_idx").on(t.templeId, t.createdAt.desc()),
    uniqueIndex("crowd_alerts_open_uq")
      .on(
        t.templeId,
        sql`coalesce(${t.gateId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
        t.kind,
        t.subject,
      )
      .where(sql`${t.resolvedAt} is null`),
    check(
      "crowd_alerts_kind_ck",
      sql`${t.kind} in ('CROWD_RISING','CROWD_EASING','FESTIVAL_PEAK','FORECAST_PEAK')`,
    ),
    check("crowd_alerts_vigilance_ck", sql`${t.vigilance} in ('GREEN','YELLOW','ORANGE','RED')`),
    check(
      "crowd_alerts_class_ck",
      sql`${t.dataClass} in ('OBSERVED','ESTIMATED','HISTORICAL','FORECAST','SIMULATED')`,
    ),
    check("crowd_alerts_window_ck", sql`${t.endsAt} is null or ${t.endsAt} > ${t.startsAt}`),
  ],
);

/** Authorised counter devices (R3): each has its own key; only the SHA-256 of the key is stored. */
export const counterKeys = pgTable(
  "counter_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    gateId: uuid("gate_id").references(() => templeGates.id),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    lastUsedAt: ts("last_used_at"),
    revokedAt: ts("revoked_at"),
    revokedBy: uuid("revoked_by").references(() => users.id),
  },
  (t) => [
    uniqueIndex("counter_keys_hash_uq").on(t.keyHash),
    index("counter_keys_temple_idx").on(t.templeId),
    check("counter_keys_hash_ck", sql`${t.keyHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

/**
 * "Notify me when crowd is low" (R4, ADR-054): one devotee waiting for one temple to become calm today.
 * Sent once, from a fresh reading only (never a forecast), then closed; expires at the end of the IST day.
 */
export const crowdWatches = pgTable(
  "crowd_watches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    expiresAt: ts("expires_at").notNull(),
    notifiedAt: ts("notified_at"),
  },
  (t) => [
    uniqueIndex("crowd_watches_open_uq")
      .on(t.userId, t.templeId)
      .where(sql`${t.notifiedAt} is null`),
    index("crowd_watches_temple_open_idx")
      .on(t.templeId, t.expiresAt)
      .where(sql`${t.notifiedAt} is null`),
    check("crowd_watches_window_ck", sql`${t.expiresAt} > ${t.createdAt}`),
  ],
);
