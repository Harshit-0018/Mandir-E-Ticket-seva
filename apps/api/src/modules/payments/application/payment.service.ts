import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  Attendee,
  type BookingPayment,
  type CreatePaymentOrderBody,
  type PaymentOptions,
  type PaymentOrder,
  type PaymentResult,
  type PaymentStatus,
  type VerifyPaymentBody,
} from "@mds/contracts";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { AppException } from "../../../common/app-exception.js";
import { ENV } from "../../../config/config.module.js";
import { authBaseUrl, type Env, paymentsEnabled } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { BookingService } from "../../booking/index.js";
import { bookings } from "../../booking/infra/schema.js";
import { users } from "../../identity/infra/schema.js";
import { OutboxWriter } from "../../outbox/index.js";
import { checkoutSignatureValid, webhookSignatureValid } from "../domain/signature.js";
import { payments } from "../infra/schema.js";
import { RazorpayClient } from "./razorpay.client.js";

/** Refund one payment (internal id): late payments and payments for bookings that were cancelled. */
export const PAYMENT_REFUND_REQUESTED = "payment.refund_requested";

type Actor = { userId: string; email: string; name: string };
type Row = typeof payments.$inferSelect;

const Attendees = z.array(Attendee);
const WebhookEvent = z.object({
  event: z.string(),
  payload: z
    .object({
      payment: z
        .object({
          entity: z.object({
            id: z.string(),
            order_id: z.string().nullable().optional(),
            amount: z.number().optional(),
            error_description: z.string().nullable().optional(),
          }),
        })
        .optional(),
      refund: z
        .object({ entity: z.object({ id: z.string(), payment_id: z.string(), status: z.string() }) })
        .optional(),
    })
    .default({}),
});

const unavailable = () =>
  new AppException(
    "PAYMENTS_UNAVAILABLE",
    503,
    "Payments are not available",
    "Paid darshan cannot be booked at the moment. Please try again later.",
  );

/** Paid darshan through Razorpay (ADR-047). Test mode only; the booking is made only after verified payment. */
@Injectable()
export class PaymentService {
  private readonly log = new Logger(PaymentService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(BookingService) private readonly booking: BookingService,
    @Inject(RazorpayClient) private readonly razorpay: RazorpayClient,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
  ) {}

  options(): PaymentOptions {
    const enabled = paymentsEnabled(this.env);
    return { enabled, mode: enabled ? "TEST" : null };
  }

  /** Start paying for a hold: one Razorpay order per hold (retries reuse it), the hold is kept while paying. */
  async createOrder(actor: Actor, body: CreatePaymentOrderBody): Promise<PaymentOrder> {
    if (!paymentsEnabled(this.env)) throw unavailable();
    const holdUntil = new Date(Date.now() + this.env.PAYMENT_HOLD_SECONDS * 1000);

    const existing = await this.db.transaction(async (tx) => {
      const info = await this.requirePayableHold(tx, actor, body);
      const [open] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.holdId, body.holdId), eq(payments.status, "CREATED")))
        .for("update");
      if (!open) return { info, open: null };
      await tx
        .update(payments)
        .set({ pendingAttendees: body.attendees, updatedAt: new Date() })
        .where(eq(payments.id, open.id));
      const expires = await this.booking.extendHold(tx, body.holdId, holdUntil);
      return { info, open, expires };
    });
    if (existing.open) return this.orderDto(existing.open, existing.info.ctx, actor, existing.expires!);

    const { info } = existing;
    const order = await this.razorpay
      .createOrder({
        amountPaise: info.amountPaise,
        receipt: body.holdId.replace(/-/g, "").slice(0, 32),
        notes: { hold: body.holdId, temple: info.ctx.temple.slug, mode: "test" },
      })
      .catch((err: unknown) => {
        this.log.warn(`Razorpay order failed: ${String(err)}`);
        throw unavailable();
      });
    if (order.amount !== info.amountPaise || order.currency !== "INR") throw unavailable();

    return this.db.transaction(async (tx) => {
      const again = await this.requirePayableHold(tx, actor, body);
      const [row] = await tx
        .insert(payments)
        .values({
          templeId: again.ctx.temple.id,
          userId: actor.userId,
          holdId: body.holdId,
          amountPaise: info.amountPaise,
          providerOrderId: order.id,
          pendingAttendees: body.attendees,
        })
        .returning();
      const expires = await this.booking.extendHold(tx, body.holdId, holdUntil);
      await this.audit.record(tx, {
        actor,
        templeId: again.ctx.temple.id,
        action: "payment.order_created",
        entity: "payment",
        entityId: row!.id,
        after: { amountPaise: info.amountPaise, mode: "TEST" },
      });
      return this.orderDto(row!, again.ctx, actor, expires);
    });
  }

  /** The browser's Checkout result: verified against OUR order id with the key secret, then completed. */
  async verify(actor: Actor, body: VerifyPaymentBody): Promise<PaymentResult> {
    if (!paymentsEnabled(this.env)) throw unavailable();
    const [row] = await this.db
      .select()
      .from(payments)
      .where(and(eq(payments.providerOrderId, body.orderId), eq(payments.userId, actor.userId)));
    if (!row) throw new AppException("NOT_FOUND", 404, "Payment not found");
    if (
      !checkoutSignatureValid(
        row.providerOrderId,
        body.paymentId,
        body.signature,
        this.env.RAZORPAY_KEY_SECRET!,
      )
    ) {
      throw new AppException(
        "PAYMENT_INVALID",
        400,
        "Payment could not be verified",
        "Please contact support.",
      );
    }
    return this.complete(row.providerOrderId, body.paymentId, "checkout");
  }

  /** Payment page for the app (no sign-in): Checkout → callback here → back to the app. */
  async verifyFromCallback(
    orderId: string,
    paymentId: string,
    signature: string,
  ): Promise<PaymentResult | null> {
    if (!paymentsEnabled(this.env)) return null;
    const [row] = await this.db.select().from(payments).where(eq(payments.providerOrderId, orderId));
    if (
      !row ||
      !checkoutSignatureValid(row.providerOrderId, paymentId, signature, this.env.RAZORPAY_KEY_SECRET!)
    )
      return null;
    return this.complete(row.providerOrderId, paymentId, "app-callback");
  }

  /** Razorpay webhooks: payment.captured / order.paid complete, payment.failed, refund.processed. */
  async webhook(rawBody: Buffer, signature: string | undefined): Promise<void> {
    if (!paymentsEnabled(this.env)) throw unavailable();
    if (!signature || !webhookSignatureValid(rawBody, signature, this.env.RAZORPAY_WEBHOOK_SECRET!)) {
      throw new AppException("PAYMENT_INVALID", 400, "Invalid signature");
    }
    const parsed = WebhookEvent.safeParse(JSON.parse(rawBody.toString("utf8")));
    if (!parsed.success) return;
    const { event, payload } = parsed.data;
    const pay = payload.payment?.entity;
    if ((event === "payment.captured" || event === "order.paid") && pay?.order_id) {
      await this.complete(pay.order_id, pay.id, "webhook");
    } else if (event === "payment.failed" && pay?.order_id) {
      await this.db
        .update(payments)
        .set({
          status: "FAILED",
          failureReason: pay.error_description ?? "Payment failed",
          updatedAt: new Date(),
        })
        .where(and(eq(payments.providerOrderId, pay.order_id), eq(payments.status, "CREATED")));
    } else if (event === "refund.processed" && payload.refund) {
      const r = payload.refund.entity;
      await this.db
        .update(payments)
        .set({ status: "REFUNDED", refundedAt: new Date(), providerRefundId: r.id, updatedAt: new Date() })
        .where(and(eq(payments.providerPaymentId, r.payment_id), eq(payments.status, "REFUND_PENDING")));
    }
  }

  /**
   * Mark the order paid and make the booking, exactly once (row lock). If the booking can no longer be made
   * (hold expired, slot closed, price changed) the payment is refunded automatically.
   */
  async complete(orderId: string, paymentId: string, source: string): Promise<PaymentResult> {
    const result = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(payments)
        .where(eq(payments.providerOrderId, orderId))
        .for("update");
      if (!row) throw new AppException("NOT_FOUND", 404, "Payment not found");
      if (row.providerPaymentId) {
        if (row.providerPaymentId !== paymentId) {
          // A second successful payment on the same order: refund that one, keep the first.
          this.log.warn(`Extra payment ${paymentId} on order ${orderId}; refunding it`);
          await this.outbox.enqueue(tx, {
            eventType: PAYMENT_REFUND_REQUESTED,
            aggregateType: "payment",
            aggregateId: row.id,
            templeId: row.templeId,
            payload: { paymentRowId: row.id, extraPaymentId: paymentId, reason: "DUPLICATE_PAYMENT" },
          });
        }
        return this.resultOf(tx, row);
      }
      const now = new Date();
      await tx
        .update(payments)
        .set({ status: "PAID", providerPaymentId: paymentId, paidAt: now, updatedAt: now })
        .where(eq(payments.id, row.id));
      const actor = await this.actorOf(tx, row.userId);
      const attendees = Attendees.safeParse(row.pendingAttendees);
      let bookingId: string | null = null;
      let refundReason: string | null = null;
      try {
        const made = await tx.transaction(async (sp) =>
          this.booking.confirm(
            sp,
            actor,
            { holdId: row.holdId, attendees: attendees.success ? attendees.data : [] },
            { amountPaise: row.amountPaise },
          ),
        );
        const [b] = await tx.select({ id: bookings.id }).from(bookings).where(eq(bookings.ref, made.ref));
        bookingId = b!.id;
      } catch (err) {
        if (!(err instanceof AppException)) throw err;
        refundReason = err.code;
      }
      const [updated] = await tx
        .update(payments)
        .set(
          bookingId
            ? { bookingId, pendingAttendees: null, updatedAt: now }
            : {
                status: "REFUND_PENDING",
                refundReason,
                refundRequestedAt: now,
                pendingAttendees: null,
                updatedAt: now,
              },
        )
        .where(eq(payments.id, row.id))
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId: row.templeId,
        action: bookingId ? "payment.paid" : "payment.paid_unbooked",
        entity: "payment",
        entityId: row.id,
        after: { amountPaise: row.amountPaise, source, ...(refundReason ? { refundReason } : {}) },
      });
      if (!bookingId) {
        await this.outbox.enqueue(tx, {
          eventType: PAYMENT_REFUND_REQUESTED,
          aggregateType: "payment",
          aggregateId: row.id,
          templeId: row.templeId,
          payload: { paymentRowId: row.id, reason: refundReason },
        });
      }
      return this.resultOf(tx, updated!);
    });
    return result;
  }

  /** A paid booking was cancelled (booking.refund_due): refund its payment. */
  async refundForBooking(bookingId: string, reason: string): Promise<void> {
    const [row] = await this.db
      .update(payments)
      .set({
        status: "REFUND_PENDING",
        refundReason: reason,
        refundRequestedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(payments.bookingId, bookingId), eq(payments.status, "PAID")))
      .returning();
    if (row) await this.sendRefund(row, row.providerPaymentId!, row.amountPaise);
  }

  /** Outbox: refund a payment row (late payment) or an extra payment on the same order. */
  async refundRequested(paymentRowId: string, extraPaymentId?: string): Promise<void> {
    const [row] = await this.db.select().from(payments).where(eq(payments.id, paymentRowId));
    if (!row) return;
    if (extraPaymentId) {
      await this.razorpay.refund(extraPaymentId, row.amountPaise, { reason: "duplicate payment" });
      return;
    }
    if (row.status !== "REFUND_PENDING" || row.providerRefundId) return;
    await this.sendRefund(row, row.providerPaymentId!, row.amountPaise);
  }

  private async sendRefund(row: Row, paymentId: string, amountPaise: number) {
    if (row.providerRefundId) return;
    const refund = await this.razorpay.refund(paymentId, amountPaise, {
      reason: row.refundReason ?? "refund",
    });
    await this.db
      .update(payments)
      .set({
        providerRefundId: refund.id,
        ...(refund.status === "processed" ? { status: "REFUNDED" as const, refundedAt: new Date() } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(payments.id, row.id), eq(payments.status, "REFUND_PENDING")));
  }

  /** Payment of one of my bookings (null for free darshan). */
  async forBooking(userId: string, ref: string): Promise<BookingPayment | null> {
    const [r] = await this.db
      .select({ p: payments })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .where(and(eq(bookings.ref, ref), eq(bookings.userId, userId)));
    if (!r) return null;
    const p = r.p;
    return {
      status: p.status as PaymentStatus,
      amountPaise: p.amountPaise,
      currency: "INR",
      mode: "TEST",
      paymentId: p.providerPaymentId,
      paidAt: p.paidAt?.toISOString() ?? null,
      refundedAt: p.refundedAt?.toISOString() ?? null,
      refundReason: p.refundReason,
    };
  }

  /** Order details for the app's payment page (public: knowing an order id only lets you pay for it). */
  async orderForPage(orderId: string) {
    const [row] = await this.db.select().from(payments).where(eq(payments.providerOrderId, orderId));
    if (!row || row.status !== "CREATED" || !paymentsEnabled(this.env)) return null;
    return { orderId: row.providerOrderId, amountPaise: row.amountPaise, keyId: this.env.RAZORPAY_KEY_ID! };
  }

  // ---------- helpers ----------

  private async requirePayableHold(tx: Tx, actor: Actor, body: CreatePaymentOrderBody) {
    const info = await this.booking.holdForPayment(tx, actor.userId, body.holdId);
    if (!info) {
      throw new AppException(
        "HOLD_EXPIRED",
        410,
        "Your hold has expired",
        "The places were released because the booking was not completed in time. Please choose the slot again.",
      );
    }
    if (info.amountPaise <= 0) {
      throw new AppException(
        "CONFLICT",
        409,
        "No payment needed",
        "This darshan is free; confirm it directly.",
      );
    }
    if (body.attendees.length !== info.hold.pax) {
      throw new AppException(
        "VALIDATION_FAILED",
        400,
        "Attendee details missing",
        `Enter details for exactly ${info.hold.pax} ${info.hold.pax === 1 ? "person" : "people"}.`,
        [{ path: "attendees", message: `Expected ${info.hold.pax} attendees` }],
      );
    }
    return info;
  }

  private orderDto(
    row: Row,
    ctx: NonNullable<Awaited<ReturnType<BookingService["holdForPayment"]>>>["ctx"],
    actor: Actor,
    holdExpiresAt: Date,
  ): PaymentOrder {
    return {
      orderId: row.providerOrderId,
      keyId: this.env.RAZORPAY_KEY_ID!,
      amountPaise: row.amountPaise,
      currency: "INR",
      mode: "TEST",
      description: `${ctx.type.nameEn}, ${ctx.slot.localDate}`,
      templeName: ctx.temple.name,
      prefillEmail: actor.email,
      holdExpiresAt: holdExpiresAt.toISOString(),
      appCheckoutUrl: `${authBaseUrl(this.env)}/v1/payments/app-checkout?order=${encodeURIComponent(row.providerOrderId)}`,
    };
  }

  private async resultOf(db: Database | Tx, row: Row): Promise<PaymentResult> {
    return {
      status: row.status as PaymentStatus,
      bookingRef: row.bookingId ? await this.booking.refOf(db, row.bookingId) : null,
      refundReason: row.refundReason,
    };
  }

  private async actorOf(tx: Tx, userId: string): Promise<Actor> {
    const [u] = await tx
      .select({ email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, userId));
    return { userId, email: u?.email ?? "", name: u?.name ?? "" };
  }
}
