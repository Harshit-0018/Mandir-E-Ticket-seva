/**
 * Scheduling tables (M3). Darshan types and their weekly templates and date exceptions are the
 * temple's intent; `slots` + `slot_inventory` are materialised from them for the booking window.
 * Overlap of templates is prevented by an exclusion constraint added in migration 0004 (not
 * expressible in Drizzle); capacity invariants are CHECK constraints on slot_inventory (ADR-015).
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../../identity/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const darshanTypes = pgTable(
  "darshan_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    code: text("code").notNull(),
    nameEn: text("name_en").notNull(),
    nameHi: text("name_hi"),
    nameTa: text("name_ta"),
    nameTe: text("name_te"),
    descriptionEn: text("description_en"),
    descriptionHi: text("description_hi"),
    descriptionTa: text("description_ta"),
    descriptionTe: text("description_te"),
    durationMinutes: integer("duration_minutes").notNull(),
    maxGroupSize: integer("max_group_size").notNull(),
    bookingWindowDays: integer("booking_window_days").notNull(),
    cancellationCutoffMinutes: integer("cancellation_cutoff_minutes").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Price per person in paise; 0 = free (ADR-047). */
    pricePaise: integer("price_paise").notNull().default(0),
    status: text("status").notNull().default("DRAFT"),
    /** Last local date for which slots have been materialised; the sweeper extends it daily. */
    materialisedThrough: date("materialised_through", { mode: "string" }),
    lastChange: jsonb("last_change"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("darshan_types_temple_code_uq").on(t.templeId, t.code),
    check("darshan_types_status_ck", sql`${t.status} in ('DRAFT','ACTIVE','INACTIVE')`),
    check("darshan_types_price_ck", sql`${t.pricePaise} between 0 and 10000000`),
    check(
      "darshan_types_limits_ck",
      sql`${t.durationMinutes} between 5 and 600 and ${t.maxGroupSize} between 1 and 20
          and ${t.bookingWindowDays} between 1 and 90 and ${t.cancellationCutoffMinutes} between 0 and 10080`,
    ),
    index("darshan_types_sweep_idx").on(t.status, t.materialisedThrough),
  ],
);

export const scheduleTemplates = pgTable(
  "schedule_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    darshanTypeId: uuid("darshan_type_id")
      .notNull()
      .references(() => darshanTypes.id, { onDelete: "cascade" }),
    weekday: smallint("weekday").notNull(),
    /** Minutes after local midnight (IST). */
    startMinute: integer("start_minute").notNull(),
    endMinute: integer("end_minute").notNull(),
    slotMinutes: integer("slot_minutes").notNull(),
    capacity: integer("capacity").notNull(),
    validFrom: date("valid_from", { mode: "string" }).notNull(),
    validTo: date("valid_to", { mode: "string" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("schedule_templates_type_idx").on(t.darshanTypeId),
    check("schedule_templates_weekday_ck", sql`${t.weekday} between 0 and 6`),
    check(
      "schedule_templates_window_ck",
      sql`${t.startMinute} >= 0 and ${t.endMinute} <= 1440 and ${t.endMinute} - ${t.startMinute} >= ${t.slotMinutes}`,
    ),
    check("schedule_templates_slot_ck", sql`${t.slotMinutes} between 5 and 240 and ${t.capacity} > 0`),
    check("schedule_templates_validity_ck", sql`${t.validTo} is null or ${t.validTo} >= ${t.validFrom}`),
  ],
);

export const scheduleExceptions = pgTable(
  "schedule_exceptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    darshanTypeId: uuid("darshan_type_id")
      .notNull()
      .references(() => darshanTypes.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    kind: text("kind").notNull(),
    capacityPercent: integer("capacity_percent"),
    /** CUSTOM only: [{startTime, endTime, slotMinutes, capacity}] replacing the weekly template. */
    windows: jsonb("windows"),
    reason: text("reason").notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("schedule_exceptions_type_date_uq").on(t.darshanTypeId, t.date),
    check("schedule_exceptions_kind_ck", sql`${t.kind} in ('CLOSED','CAPACITY','CUSTOM')`),
    check(
      "schedule_exceptions_payload_ck",
      sql`(${t.kind} = 'CAPACITY') = (${t.capacityPercent} is not null)
          and (${t.kind} = 'CUSTOM') = (${t.windows} is not null)
          and (${t.capacityPercent} is null or ${t.capacityPercent} between 1 and 300)`,
    ),
  ],
);

export const slots = pgTable(
  "slots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    darshanTypeId: uuid("darshan_type_id")
      .notNull()
      .references(() => darshanTypes.id),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    localDate: date("local_date", { mode: "string" }).notNull(),
    status: text("status").notNull().default("OPEN"),
    needsReview: boolean("needs_review").notNull().default(false),
    reviewReason: text("review_reason"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("slots_type_start_uq").on(t.darshanTypeId, t.startsAt),
    index("slots_temple_date_idx").on(t.templeId, t.localDate),
    index("slots_review_idx")
      .on(t.templeId)
      .where(sql`${t.needsReview}`),
    check("slots_status_ck", sql`${t.status} in ('OPEN','CLOSED')`),
    check("slots_time_ck", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

/** One row per slot; the only place capacity is counted (ADR-015). */
export const slotInventory = pgTable(
  "slot_inventory",
  {
    slotId: uuid("slot_id")
      .primaryKey()
      .references(() => slots.id, { onDelete: "cascade" }),
    capacity: integer("capacity").notNull(),
    held: integer("held").notNull().default(0),
    booked: integer("booked").notNull().default(0),
    version: integer("version").notNull().default(0),
  },
  (t) => [
    check(
      "slot_inventory_capacity_ck",
      sql`${t.capacity} >= 0 and ${t.held} >= 0 and ${t.booked} >= 0 and ${t.held} + ${t.booked} <= ${t.capacity}`,
    ),
  ],
);
