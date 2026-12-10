import { createHmac, timingSafeEqual } from "node:crypto";

const hex = (key: string, data: string | Buffer) => createHmac("sha256", key).update(data).digest("hex");

function same(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Razorpay Checkout's proof of payment: HMAC-SHA256(order_id + "|" + payment_id) with the key secret.
 * `orderId` must be the order WE created, never one taken from the browser alone.
 */
export function checkoutSignatureValid(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
) {
  return same(hex(keySecret, `${orderId}|${paymentId}`), signature);
}

/** Razorpay webhook: HMAC-SHA256 of the exact request body with the webhook secret (X-Razorpay-Signature). */
export function webhookSignatureValid(rawBody: Buffer, signature: string, webhookSecret: string) {
  return same(hex(webhookSecret, rawBody), signature);
}

/** For tests and the fake gateway: what Razorpay would send. */
export const signCheckout = (orderId: string, paymentId: string, keySecret: string) =>
  hex(keySecret, `${orderId}|${paymentId}`);
export const signWebhook = (rawBody: string | Buffer, webhookSecret: string) => hex(webhookSecret, rawBody);
