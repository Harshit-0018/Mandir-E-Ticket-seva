import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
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
});

/** Sends booking confirmation and cancellation emails, delivered (and retried) through the outbox. */
@Injectable()
export class BookingEmailHandler implements OnModuleInit {
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    const link = (ref: string) => `${this.env.WEB_URL.replace(/\/$/, "")}/bookings/${ref}`;
    this.dispatcher.register(BOOKING_CONFIRMED, async (event) => {
      const p = Payload.parse(event.payload);
      await this.email.send(bookingConfirmedEmail(p.email, { ...p, link: link(p.ref) }));
    });
    this.dispatcher.register(BOOKING_CANCELLED, async (event) => {
      const p = Payload.parse(event.payload);
      await this.email.send(bookingCancelledEmail(p.email, { ...p, link: link(p.ref) }));
    });
  }
}
