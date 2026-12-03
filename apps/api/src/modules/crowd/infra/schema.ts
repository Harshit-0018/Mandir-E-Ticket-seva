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
