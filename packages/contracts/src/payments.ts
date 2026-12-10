/** Payments for paid darshan (ADR-047). Razorpay, test mode only until live payments are approved. */
import { z } from "zod";
import { Attendee } from "./booking.js";

export const PaymentStatus = z.enum(["CREATED", "PAID", "FAILED", "REFUND_PENDING", "REFUNDED"]);
export type PaymentStatus = z.infer<typeof PaymentStatus>;

/** Whether paid darshan can be booked right now (Razorpay keys configured) and in which mode. */
export const PaymentOptions = z.object({ enabled: z.boolean(), mode: z.enum(["TEST"]).nullable() });
export type PaymentOptions = z.infer<typeof PaymentOptions>;

export const CreatePaymentOrderBody = z.object({
  holdId: z.uuid(),
  attendees: z.array(Attendee).min(1).max(20),
});
export type CreatePaymentOrderBody = z.infer<typeof CreatePaymentOrderBody>;

/** What the payer's browser needs to open Razorpay Checkout (never the secret). */
export const PaymentOrder = z.object({
  orderId: z.string(),
  keyId: z.string(),
  amountPaise: z.number().int(),
  currency: z.literal("INR"),
  mode: z.enum(["TEST"]),
  description: z.string(),
  templeName: z.string(),
  prefillEmail: z.string().nullable(),
  /** Hold is kept until then while the person pays. */
  holdExpiresAt: z.iso.datetime({ offset: true }),
  /** Page that opens Checkout in a phone's browser and returns to the app. */
  appCheckoutUrl: z.string(),
});
export type PaymentOrder = z.infer<typeof PaymentOrder>;

export const VerifyPaymentBody = z.object({
  orderId: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/),
  paymentId: z.string().regex(/^pay_[A-Za-z0-9]{6,40}$/),
  signature: z.string().regex(/^[a-f0-9]{64}$/),
});
export type VerifyPaymentBody = z.infer<typeof VerifyPaymentBody>;

/** Outcome after payment: the booking, or why there is none (the money is then refunded automatically). */
export const PaymentResult = z.object({
  status: PaymentStatus,
  bookingRef: z.string().nullable(),
  /** Set when the payment arrived but the booking could not be made (e.g. the hold had expired). */
  refundReason: z.string().nullable(),
});
export type PaymentResult = z.infer<typeof PaymentResult>;

export const BookingPayment = z.object({
  status: PaymentStatus,
  amountPaise: z.number().int(),
  currency: z.literal("INR"),
  mode: z.enum(["TEST"]),
  paymentId: z.string().nullable(),
  paidAt: z.iso.datetime({ offset: true }).nullable(),
  refundedAt: z.iso.datetime({ offset: true }).nullable(),
  refundReason: z.string().nullable(),
});
export type BookingPayment = z.infer<typeof BookingPayment>;
