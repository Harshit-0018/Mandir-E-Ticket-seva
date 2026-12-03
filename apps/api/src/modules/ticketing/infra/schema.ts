/**
 * Gate scans (M5). Every admission and every refused scan is recorded: admissions are the
 * authoritative attendance record, refusals feed fraud and operations analysis.
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "../../identity/infra/schema.js";
import { bookings } from "../../booking/infra/schema.js";
import { templeGates } from "../../catalog/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const checkIns = pgTable(
  "check_ins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    /** Null when the scanned code matched no booking of this temple. */
    bookingId: uuid("booking_id").references(() => bookings.id),
    gateId: uuid("gate_id").references(() => templeGates.id),
    admitted: smallint("admitted").notNull().default(0),
    result: text("result").notNull(),
    method: text("method").notNull(),
    staffUserId: uuid("staff_user_id")
      .notNull()
      .references(() => users.id),
    deviceId: text("device_id"),
    scannedAt: ts("scanned_at").notNull().defaultNow(),
  },
  (t) => [
    index("check_ins_temple_time_idx").on(t.templeId, t.scannedAt),
    index("check_ins_booking_idx").on(t.bookingId),
    check(
      "check_ins_result_ck",
      sql`${t.result} in ('VALID','ALREADY_USED','CANCELLED','NO_SHOW','TOO_EARLY','TOO_LATE','WRONG_TEMPLE','INVALID','NOT_FOUND')`,
    ),
    check("check_ins_method_ck", sql`${t.method} in ('QR','MANUAL')`),
    check(
      "check_ins_admitted_ck",
      sql`(${t.result} = 'VALID') = (${t.admitted} > 0) and ${t.admitted} between 0 and 20`,
    ),
  ],
);
