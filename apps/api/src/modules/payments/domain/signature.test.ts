import { describe, expect, it } from "vitest";
import { checkoutSignatureValid, signCheckout, signWebhook, webhookSignatureValid } from "./signature.js";

describe("Razorpay signatures (ADR-047)", () => {
  it("matches Razorpay's documented HMAC-SHA256 of order_id|payment_id", () => {
    // Independently computed: HMAC_SHA256(key "secret", "order_abc|pay_xyz").
    expect(signCheckout("order_abc", "pay_xyz", "secret")).toBe(
      "6c4490ce5c4839b0437f2b5dccb1fc7301518f94c6d1165b96d0903bfd33b2ae",
    );
    const sig = signCheckout("order_abc", "pay_xyz", "secret");
    expect(sig).toMatch(/^[a-f0-9]{64}$/);
    expect(checkoutSignatureValid("order_abc", "pay_xyz", sig, "secret")).toBe(true);
  });

  it("rejects a signature for another order, another payment, another key, or garbage", () => {
    const sig = signCheckout("order_abc", "pay_xyz", "secret");
    expect(checkoutSignatureValid("order_other", "pay_xyz", sig, "secret")).toBe(false);
    expect(checkoutSignatureValid("order_abc", "pay_other", sig, "secret")).toBe(false);
    expect(checkoutSignatureValid("order_abc", "pay_xyz", sig, "other-secret")).toBe(false);
    expect(checkoutSignatureValid("order_abc", "pay_xyz", "short", "secret")).toBe(false);
  });

  it("verifies webhooks over the exact bytes", () => {
    const body = Buffer.from('{"event":"payment.captured"}');
    const sig = signWebhook(body, "whsec");
    expect(webhookSignatureValid(body, sig, "whsec")).toBe(true);
    expect(webhookSignatureValid(Buffer.from('{"event": "payment.captured"}'), sig, "whsec")).toBe(false);
    expect(webhookSignatureValid(body, sig, "other")).toBe(false);
  });
});
