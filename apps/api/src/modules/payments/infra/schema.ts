/**
 * Payments for paid darshan (ADR-047). One row per Razorpay order. The money goes to the account whose keys are
 * configured (in test mode no money moves). Attendee names are kept only until the booking is made.
 */
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { bookingHolds, bookings } from "../../booking/infra/schema.js";
import { users } from "../../identity/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    holdId: uuid("hold_id")
      .notNull()
      .references(() => bookingHolds.id),
    bookingId: uuid("booking_id").references(() => bookings.id),
    provider: text("provider").notNull().default("RAZORPAY"),
    mode: text("mode").notNull().default("TEST"),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    providerOrderId: text("provider_order_id").notNull(),
    providerPaymentId: text("provider_payment_id"),
    status: text("status").notNull().default("CREATED"),
    /** Names and age groups for the booking, kept only until it is made (then null). */
    pendingAttendees: jsonb("pending_attendees"),
    failureReason: text("failure_reason"),
    refundReason: text("refund_reason"),
    providerRefundId: text("provider_refund_id"),
    createdAt: ts("created_at").notNull().defaultNow(),
    paidAt: ts("paid_at"),
    refundRequestedAt: ts("refund_requested_at"),
    refundedAt: ts("refunded_at"),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_order_uq").on(t.providerOrderId),
    uniqueIndex("payments_payment_uq").on(t.providerPaymentId),
    uniqueIndex("payments_booking_uq").on(t.bookingId),
    // At most one open order per hold: retries reuse it.
    uniqueIndex("payments_open_hold_uq")
      .on(t.holdId)
      .where(sql`${t.status} = 'CREATED'`),
    index("payments_user_idx").on(t.userId, t.createdAt),
    check("payments_status_ck", sql`${t.status} in ('CREATED','PAID','FAILED','REFUND_PENDING','REFUNDED')`),
    check("payments_mode_ck", sql`${t.mode} in ('TEST','LIVE')`),
    check("payments_provider_ck", sql`${t.provider} = 'RAZORPAY'`),
    check("payments_amount_ck", sql`${t.amountPaise} > 0`),
    check("payments_currency_ck", sql`${t.currency} = 'INR'`),
    // Paid (or being refunded) always names Razorpay's payment; a refund always has a reason.
    check(
      "payments_paid_has_payment_ck",
      sql`${t.status} in ('CREATED','FAILED') or (${t.providerPaymentId} is not null and ${t.paidAt} is not null)`,
    ),
    check(
      "payments_refund_has_reason_ck",
      sql`${t.status} not in ('REFUND_PENDING','REFUNDED') or ${t.refundReason} is not null`,
    ),
    check("payments_refunded_at_ck", sql`${t.status} <> 'REFUNDED' or ${t.refundedAt} is not null`),
  ],
);
