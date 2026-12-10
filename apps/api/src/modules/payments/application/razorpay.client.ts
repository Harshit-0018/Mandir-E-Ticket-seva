import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";

export const RAZORPAY_API = "https://api.razorpay.com/v1";

const Order = z.object({ id: z.string(), amount: z.number(), currency: z.string(), status: z.string() });
const Refund = z.object({ id: z.string(), status: z.string(), amount: z.number() });

export class RazorpayError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Minimal Razorpay REST client (orders and refunds) over fetch with Basic auth. No SDK dependency. */
@Injectable()
export class RazorpayClient {
  constructor(@Inject(ENV) private readonly env: Env) {}

  private async call<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
    const auth = Buffer.from(`${this.env.RAZORPAY_KEY_ID}:${this.env.RAZORPAY_KEY_SECRET}`).toString(
      "base64",
    );
    const res = await fetch(`${RAZORPAY_API}${path}`, {
      method: "POST",
      headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      const desc = (json as { error?: { description?: string } }).error?.description ?? `HTTP ${res.status}`;
      throw new RazorpayError(res.status, desc);
    }
    return schema.parse(json);
  }

  createOrder(input: { amountPaise: number; receipt: string; notes: Record<string, string> }) {
    return this.call(
      "/orders",
      { amount: input.amountPaise, currency: "INR", receipt: input.receipt, notes: input.notes },
      Order,
    );
  }

  /** Full refund of a captured payment. Razorpay processes it and confirms with refund.processed. */
  refund(paymentId: string, amountPaise: number, notes: Record<string, string>) {
    return this.call(
      `/payments/${encodeURIComponent(paymentId)}/refund`,
      { amount: amountPaise, notes },
      Refund,
    );
  }
}
