import { randomBytes } from "node:crypto";
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { ApiExcludeEndpoint, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  BookingPayment,
  CreatePaymentOrderBody,
  PaymentOptions,
  PaymentOrder,
  PaymentResult,
  VerifyPaymentBody,
} from "@mds/contracts";
import type { Request, Response } from "express";
import { z } from "zod";
import { AppException } from "../../../common/app-exception.js";
import { CurrentPrincipal, Public } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { ENV } from "../../../config/config.module.js";
import { authBaseUrl, type Env } from "../../../config/env.js";
import { PaymentService } from "../application/payment.service.js";

const OrderQuery = z.object({ order: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/) });
const Ref = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{10}$/);
const APP_RETURN = "mandirdarshan://payment";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Paid darshan through Razorpay, test mode (ADR-047). */
@ApiTags("payments")
@Controller()
export class PaymentController {
  constructor(
    @Inject(PaymentService) private readonly payments: PaymentService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get("payments/options")
  @Public()
  @ApiOperation({
    summary: "Whether paid darshan can be booked now (Razorpay keys configured), and the mode",
  })
  @ApiResponse({ status: 200, standardSchema: PaymentOptions })
  options(): PaymentOptions {
    return this.payments.options();
  }

  @Post("payments/orders")
  @ApiOperation({
    summary: "Start paying for a hold (one Razorpay order per hold; the hold is kept while paying)",
  })
  @ApiResponse({ status: 201, standardSchema: PaymentOrder })
  createOrder(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: CreatePaymentOrderBody }) body: CreatePaymentOrderBody,
  ): Promise<PaymentOrder> {
    return this.payments.createOrder(p, body);
  }

  @Post("payments/verify")
  @HttpCode(200)
  @ApiOperation({ summary: "Checkout's result: verify Razorpay's signature, then make the booking (once)" })
  @ApiResponse({ status: 200, standardSchema: PaymentResult })
  verify(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: VerifyPaymentBody }) body: VerifyPaymentBody,
  ): Promise<PaymentResult> {
    return this.payments.verify(p, body);
  }

  @Get("bookings/:ref/payment")
  @ApiOperation({ summary: "Payment of one of my bookings (404 for free darshan)" })
  @ApiResponse({ status: 200, standardSchema: BookingPayment })
  async forBooking(
    @CurrentPrincipal() p: Principal,
    @Param("ref", { schema: Ref }) ref: string,
  ): Promise<BookingPayment> {
    const r = await this.payments.forBooking(p.userId, ref);
    if (!r) throw new AppException("NOT_FOUND", 404, "No payment for this booking");
    return r;
  }

  @Post("payments/webhook")
  @Public()
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async webhook(@Req() req: Request, @Headers("x-razorpay-signature") signature: string | undefined) {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
    await this.payments.webhook(raw, signature);
    return { ok: true };
  }

  /** The app opens this in the phone's browser: Razorpay Checkout, then back to the app. */
  @Get("payments/app-checkout")
  @Public()
  @ApiExcludeEndpoint()
  async appCheckout(@Query({ schema: OrderQuery }) q: z.infer<typeof OrderQuery>, @Res() res: Response) {
    const order = await this.payments.orderForPage(q.order);
    const nonce = randomBytes(16).toString("base64");
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'none'; script-src 'nonce-${nonce}' 'strict-dynamic' https:; frame-src https://api.razorpay.com https://checkout.razorpay.com; ` +
        `connect-src https://*.razorpay.com; img-src https: data:; style-src 'unsafe-inline' https:; font-src https: data:; ` +
        `form-action https://*.razorpay.com ${new URL(authBaseUrl(this.env)).origin}; base-uri 'none'; frame-ancestors 'none'`,
    );
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.type("html");
    if (!order) {
      res
        .status(404)
        .send(
          page(
            "This payment is no longer open.",
            `<a href="${APP_RETURN}?status=cancelled">Back to the app</a>`,
            nonce,
          ),
        );
      return;
    }
    const options = {
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amountPaise,
      currency: "INR",
      name: "Mandir Darshan Seva",
      description: "Darshan booking (TEST payment, no real money)",
      callback_url: `${authBaseUrl(this.env)}/v1/payments/app-callback`,
      redirect: true,
    };
    const script = `
      var o = ${JSON.stringify(options).replace(/</g, "\\u003c")};
      o.modal = { ondismiss: function () { location.href = ${JSON.stringify(`${APP_RETURN}?status=cancelled`)}; } };
      var s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = function () { new Razorpay(o).open(); };
      s.onerror = function () { document.getElementById("msg").textContent = "Could not load the payment page. Check your connection and try again."; };
      document.head.appendChild(s);`;
    res.send(
      page(
        `Opening the payment page… (TEST mode: no real money)`,
        `<a href="${APP_RETURN}?status=cancelled">Cancel and go back</a><script nonce="${nonce}">${script}</script>`,
        nonce,
      ),
    );
  }

  /** Razorpay posts the result here (signed); we verify it and return to the app. */
  @Post("payments/app-callback")
  @Public()
  @ApiExcludeEndpoint()
  async appCallback(@Body() body: Record<string, unknown>, @Res() res: Response) {
    const s = (k: string) => (typeof body?.[k] === "string" ? (body[k] as string) : "");
    const orderId = s("razorpay_order_id");
    const paymentId = s("razorpay_payment_id");
    const signature = s("razorpay_signature");
    let target = `${APP_RETURN}?status=failed`;
    if (
      /^order_[A-Za-z0-9]{6,40}$/.test(orderId) &&
      /^pay_[A-Za-z0-9]{6,40}$/.test(paymentId) &&
      /^[a-f0-9]{64}$/.test(signature)
    ) {
      const r = await this.payments.verifyFromCallback(orderId, paymentId, signature).catch(() => null);
      if (r?.bookingRef) target = `${APP_RETURN}?status=paid&ref=${r.bookingRef}`;
      else if (r) target = `${APP_RETURN}?status=refund`;
    }
    res.redirect(302, target);
  }
}

function page(message: string, extra: string, nonce: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mandir Darshan Seva: payment</title><style nonce="${nonce}">body{font-family:system-ui,sans-serif;background:#FFF8F0;color:#2B1A12;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px;text-align:center}a{color:#B83D0B;font-weight:600}p{font-size:18px}</style></head>
<body><main><p id="msg">${escapeHtml(message)}</p>${extra}</main></body></html>`;
}
