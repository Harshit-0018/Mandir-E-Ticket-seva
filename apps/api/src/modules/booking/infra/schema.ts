import type { CirclePlan } from "@mds/contracts";
/**
 * Booking tables (M4). Capacity is counted only in `slot_inventory` (scheduling module); holds and
 * bookings reference slots. Invariants in the database: one active hold per user per darshan type,
 * attendee count matches pax, unique human-readable booking references, idempotency keys unique per
 * user and route.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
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
import { darshanTypes, slots } from "../../scheduling/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const bookingHolds = pgTable(
  "booking_holds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    darshanTypeId: uuid("darshan_type_id")
      .notNull()
      .references(() => darshanTypes.id),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => slots.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    pax: smallint("pax").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    closedAt: ts("closed_at"),
  },
  (t) => [
    check("booking_holds_status_ck", sql`${t.status} in ('ACTIVE','CONSUMED','RELEASED','EXPIRED')`),
    check("booking_holds_pax_ck", sql`${t.pax} between 1 and 20`),
    uniqueIndex("booking_holds_one_active_uq")
      .on(t.userId, t.darshanTypeId)
      .where(sql`${t.status} = 'ACTIVE'`),
    index("booking_holds_expiry_idx")
      .on(t.expiresAt)
      .where(sql`${t.status} = 'ACTIVE'`),
    index("booking_holds_slot_active_idx")
      .on(t.slotId)
      .where(sql`${t.status} = 'ACTIVE'`),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    darshanTypeId: uuid("darshan_type_id")
      .notNull()
      .references(() => darshanTypes.id),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => slots.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    holdId: uuid("hold_id")
      .notNull()
      .references(() => bookingHolds.id),
    pax: smallint("pax").notNull(),
    /** Admitted at the gate (M5). */
    admitted: smallint("admitted").notNull().default(0),
    status: text("status").notNull().default("CONFIRMED"),
    /** Slot's IST date, denormalised for per-day limits and console lists. */
    localDate: text("local_date").notNull(),
    channel: text("channel").notNull().default("WEB"),
    /** Amount paid in paise; 0 for free darshan (ADR-047). */
    amountPaise: integer("amount_paise").notNull().default(0),
    createdAt: ts("created_at").notNull().defaultNow(),
    cancelledAt: ts("cancelled_at"),
    cancelReason: text("cancel_reason"),
    /** When the day-before reminder was queued (R2 push notifications); null = not yet. */
    reminderQueuedAt: ts("reminder_queued_at"),
  },
  (t) => [
    uniqueIndex("bookings_ref_uq").on(t.ref),
    uniqueIndex("bookings_hold_uq").on(t.holdId),
    index("bookings_user_idx").on(t.userId, t.createdAt),
    index("bookings_temple_date_idx").on(t.templeId, t.localDate),
    index("bookings_slot_idx").on(t.slotId),
    check(
      "bookings_status_ck",
      sql`${t.status} in ('CONFIRMED','CANCELLED_BY_USER','CANCELLED_BY_TEMPLE','NO_SHOW')`,
    ),
    check("bookings_pax_ck", sql`${t.pax} between 1 and 20 and ${t.admitted} between 0 and ${t.pax}`),
    check("bookings_channel_ck", sql`${t.channel} in ('WEB','APP','CONSOLE_ASSISTED')`),
    check("bookings_amount_ck", sql`${t.amountPaise} >= 0`),
    check("bookings_ref_ck", sql`${t.ref} ~ '^[0-9A-HJKMNP-TV-Z]{10}$'`),
    check(
      "bookings_cancel_ck",
      sql`(${t.status} in ('CANCELLED_BY_USER','CANCELLED_BY_TEMPLE')) = (${t.cancelledAt} is not null)`,
    ),
  ],
);

export const bookingAttendees = pgTable(
  "booking_attendees",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    displayName: text("display_name").notNull(),
    ageBand: text("age_band").notNull(),
  },
  (t) => [
    uniqueIndex("booking_attendees_position_uq").on(t.bookingId, t.position),
    check("booking_attendees_age_ck", sql`${t.ageBand} in ('CHILD','ADULT','SENIOR')`),
  ],
);

/** Stored responses of unsafe requests, so a retry with the same key replays instead of repeating. */
export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    route: text("route").notNull(),
    key: text("key").notNull(),
    requestHash: text("request_hash").notNull(),
    responseStatus: integer("response_status").notNull(),
    responseBody: jsonb("response_body").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("idempotency_keys_uq").on(t.userId, t.route, t.key),
    index("idempotency_keys_created_idx").on(t.createdAt),
  ],
);

/**
 * Waitlist for full slots (R2, ADR-035). When places free up, the worker offers them in joining order by
 * creating a hold for the waiting devotee (so capacity stays counted only in slot_inventory) and emailing
 * them a link to finish the booking before the offer expires. One open entry per user per slot.
 */
export const waitlistEntries = pgTable(
  "waitlist_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    darshanTypeId: uuid("darshan_type_id")
      .notNull()
      .references(() => darshanTypes.id),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => slots.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    pax: smallint("pax").notNull(),
    status: text("status").notNull().default("WAITING"),
    /** The hold created for the offer; its expiry is the offer deadline. */
    holdId: uuid("hold_id").references(() => bookingHolds.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    offeredAt: ts("offered_at"),
    closedAt: ts("closed_at"),
  },
  (t) => [
    check(
      "waitlist_entries_status_ck",
      sql`${t.status} in ('WAITING','OFFERED','BOOKED','EXPIRED','CANCELLED')`,
    ),
    check("waitlist_entries_pax_ck", sql`${t.pax} between 1 and 20`),
    check(
      "waitlist_entries_offer_ck",
      sql`(${t.status} in ('OFFERED','BOOKED')) <= (${t.holdId} is not null and ${t.offeredAt} is not null)`,
    ),
    check(
      "waitlist_entries_closed_ck",
      sql`(${t.status} in ('BOOKED','EXPIRED','CANCELLED')) = (${t.closedAt} is not null)`,
    ),
    uniqueIndex("waitlist_entries_open_uq")
      .on(t.userId, t.slotId)
      .where(sql`${t.status} in ('WAITING','OFFERED')`),
    uniqueIndex("waitlist_entries_hold_uq").on(t.holdId),
    index("waitlist_entries_queue_idx")
      .on(t.slotId, t.createdAt)
      .where(sql`${t.status} = 'WAITING'`),
    index("waitlist_entries_user_idx").on(t.userId, t.createdAt),
  ],
);

/** Family members a devotee saved to fill in bookings quickly: a name and an age band only. */
export const savedAttendees = pgTable(
  "saved_attendees",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    ageBand: text("age_band").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("saved_attendees_user_idx").on(t.userId),
    uniqueIndex("saved_attendees_name_uq").on(t.userId, sql`lower(${t.displayName})`),
    check("saved_attendees_age_ck", sql`${t.ageBand} in ('CHILD','ADULT','SENIOR')`),
    check("saved_attendees_name_ck", sql`char_length(${t.displayName}) between 1 and 80`),
  ],
);

export const demoQueue = pgTable(
  "demo_queue",
  {
    bookingId: uuid("booking_id").references(() => bookings.id),
    id: uuid("id").defaultRandom().primaryKey(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    day: text("day").notNull(),
    number: integer("number").notNull(),
    pax: smallint("pax").notNull(),
    joinedAt: ts("joined_at").notNull(),
    calledAt: ts("called_at"),
    servedAt: ts("served_at"),
    leftAt: ts("left_at"),
  },
  (t) => [
    uniqueIndex("demo_queue_order").on(t.templeId, t.day, t.number),
    uniqueIndex("demo_queue_active")
      .on(t.bookingId)
      .where(sql`${t.leftAt} is null`),
    check("demo_queue_group", sql`${t.pax} between 1 and 20 and ${t.number}>0`),
    check(
      "demo_queue_transition",
      sql`(${t.calledAt} is null or ${t.calledAt}>=${t.joinedAt}) and (${t.servedAt} is null or (${t.leftAt} is null and ${t.calledAt} is not null and ${t.servedAt}>=${t.calledAt} and ${t.servedAt}<${t.calledAt}+interval '10 minutes'))`,
    ),
  ],
);

export const circles = pgTable(
  "family_circles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    owner: uuid("owner")
      .notNull()
      .references(() => users.id),
    version: uuid("version").notNull().defaultRandom(),
    plan: jsonb("plan").$type<CirclePlan>(),
    meeting: text("meeting").notNull().default("none"),
    invite: text("invite").unique(),
    expires: ts("expires"),
  },
  (t) => [
    check("circle_meeting_ck", sql`${t.meeting} in ('gate','desk','parking','none')`),
    check("circle_invite_ck", sql`(${t.invite} is null)=(${t.expires} is null)`),
  ],
);
export const circleMembers = pgTable(
  "family_circle_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    circle: uuid("circle")
      .notNull()
      .references(() => circles.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id),
    seat: smallint("seat").notNull(),
    alias: text("alias").notNull(),
    answer: text("answer").notNull().default("maybe"),
    rest: boolean("rest").notNull().default(false),
    signal: text("signal").notNull().default("none"),
    at: ts("at"),
    suggestion: jsonb("suggestion").$type<CirclePlan>(),
    sharedRef: text("shared_ref").references(() => bookings.ref, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("circle_seat_uq").on(t.circle, t.seat),
    uniqueIndex("circle_alias_uq").on(t.circle, sql`lower(${t.alias})`),
    check("circle_seat_ck", sql`${t.seat} between 1 and 12`),
    check(
      "circle_signal_ck",
      sql`${t.signal} in ('none','safe','arrived') and (${t.signal}='none')=(${t.at} is null)`,
    ),
    check("circle_answer_ck", sql`${t.answer} in ('maybe','going','away')`),
  ],
);
