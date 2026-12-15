/**
 * Temple operations (M6): booking pauses and announcements. A pause stops new holds and confirmations
 * for its darshan type (or the whole temple) while it is in effect; it never touches existing bookings.
 */
import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { templeGates } from "../../catalog/infra/schema.js";
import { users } from "../../identity/infra/schema.js";
import { darshanTypes } from "../../scheduling/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const bookingPauses = pgTable(
  "booking_pauses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    darshanTypeId: uuid("darshan_type_id").references(() => darshanTypes.id),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at"),
    reason: text("reason").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    liftedAt: ts("lifted_at"),
    liftedBy: uuid("lifted_by").references(() => users.id),
  },
  (t) => [
    index("booking_pauses_temple_idx").on(t.templeId, t.startsAt),
    check("booking_pauses_range_ck", sql`${t.endsAt} is null or ${t.endsAt} > ${t.startsAt}`),
    check("booking_pauses_lift_ck", sql`(${t.liftedAt} is null) = (${t.liftedBy} is null)`),
  ],
);

export const announcements = pgTable(
  "announcements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    title: text("title").notNull(),
    body: text("body").notNull(),
    severity: text("severity").notNull().default("INFO"),
    status: text("status").notNull().default("DRAFT"),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at"),
    publishedAt: ts("published_at"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("announcements_temple_idx").on(t.templeId, t.status),
    check("announcements_severity_ck", sql`${t.severity} in ('INFO','ADVISORY','URGENT')`),
    check("announcements_status_ck", sql`${t.status} in ('DRAFT','PUBLISHED','WITHDRAWN')`),
    check("announcements_range_ck", sql`${t.endsAt} is null or ${t.endsAt} > ${t.startsAt}`),
    check("announcements_published_ck", sql`(${t.status} = 'DRAFT') = (${t.publishedAt} is null)`),
  ],
);

/** Emergency mode (ADR-049): at most one active per temple; its booking pause is created and lifted with it. */
export const templeEmergencies = pgTable(
  "temple_emergencies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    message: text("message").notNull(),
    pauseId: uuid("pause_id")
      .notNull()
      .references(() => bookingPauses.id),
    startedBy: uuid("started_by")
      .notNull()
      .references(() => users.id),
    startedAt: ts("started_at").notNull().defaultNow(),
    endedAt: ts("ended_at"),
    endedBy: uuid("ended_by").references(() => users.id),
    endMessage: text("end_message"),
    notifiedPush: integer("notified_push").notNull().default(0),
    notifiedEmail: integer("notified_email").notNull().default(0),
    notifiedWhatsapp: integer("notified_whatsapp").notNull().default(0),
  },
  (t) => [
    uniqueIndex("temple_emergencies_one_active_uq")
      .on(t.templeId)
      .where(sql`${t.endedAt} is null`),
    index("temple_emergencies_temple_idx").on(t.templeId, t.startedAt),
    check("temple_emergencies_end_ck", sql`(${t.endedAt} is null) = (${t.endedBy} is null)`),
    check("temple_emergencies_message_ck", sql`char_length(${t.message}) between 5 and 500`),
  ],
);

/** Gate to office alerts (ADR-052): raised by staff at a gate, resolved by anyone on the team. */
export const staffAlerts = pgTable(
  "staff_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    kind: text("kind").notNull(),
    gateId: uuid("gate_id").references(() => templeGates.id, { onDelete: "set null" }),
    note: text("note"),
    raisedBy: uuid("raised_by")
      .notNull()
      .references(() => users.id),
    raisedAt: ts("raised_at").notNull().defaultNow(),
    resolvedAt: ts("resolved_at"),
    resolvedBy: uuid("resolved_by").references(() => users.id),
  },
  (t) => [
    index("staff_alerts_temple_idx").on(t.templeId, t.raisedAt),
    check(
      "staff_alerts_kind_ck",
      sql`${t.kind} in ('CROWD_SURGE','MEDICAL','SECURITY','LOST_PERSON','SCANNER_PROBLEM','OTHER')`,
    ),
    check("staff_alerts_note_ck", sql`${t.note} is null or char_length(${t.note}) <= 300`),
    check("staff_alerts_resolved_ck", sql`(${t.resolvedAt} is null) = (${t.resolvedBy} is null)`),
  ],
);
