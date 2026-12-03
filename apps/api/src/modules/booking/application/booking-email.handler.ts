import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import QRCode from "qrcode";
import { z } from "zod";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import {
  bookingCancelledEmail,
  bookingConfirmedEmail,
  EMAIL_SENDER,
  type EmailSender,
} from "../../notifications/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import { PassTokenService } from "../../passes/index.js";
import { BOOKING_CANCELLED, BOOKING_CONFIRMED } from "./booking.service.js";

const Payload = z.object({
  ref: z.string(),
  email: z.email(),
  templeName: z.string(),
  darshanName: z.string(),
  localDate: z.string(),
  localStart: z.string(),
  localEnd: z.string(),
  pax: z.number().int(),
  demo: z.boolean(),
  /** Present for confirmations (M5): pass validity, so the email QR equals the pass page QR. */
  iat: z.string().optional(),
  exp: z.string().optional(),
});

/** Sends booking confirmation and cancellation emails, delivered (and retried) through the outbox. */
@Injectable()
export class BookingEmailHandler implements OnModuleInit {
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(ENV) private readonly env: Env,
    @Inject(PassTokenService) private readonly passes: PassTokenService,
  ) {}

  onModuleInit(): void {
    const link = (ref: string) => `${this.env.WEB_URL.replace(/\/$/, "")}/bookings/${ref}`;
    this.dispatcher.register(BOOKING_CONFIRMED, async (event) => {
      const p = Payload.parse(event.payload);
      const message = bookingConfirmedEmail(p.email, {
        ...p,
        link: link(p.ref),
        hasPass: Boolean(p.iat && p.exp),
      });
      if (p.iat && p.exp) {
        const token = this.passes.sign({ bid: p.ref, pax: p.pax, iat: p.iat, exp: p.exp });
        const png = await QRCode.toBuffer(token, { errorCorrectionLevel: "M", margin: 2, scale: 6 });
        message.attachments = [
          { filename: `pass-${p.ref}.png`, content: png, contentType: "image/png", cid: "pass-qr" },
        ];
      }
      await this.email.send(message);
    });
    this.dispatcher.register(BOOKING_CANCELLED, async (event) => {
      const p = Payload.parse(event.payload);
      await this.email.send(bookingCancelledEmail(p.email, { ...p, link: link(p.ref) }));
    });
  }
}
