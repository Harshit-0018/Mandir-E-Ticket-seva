import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { PushService } from "../../notifications/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import { BOOKING_CANCELLED, BOOKING_CONFIRMED, BOOKING_REMINDER } from "./booking.service.js";
import { WAITLIST_OFFERED } from "./waitlist.service.js";

const Facts = z.object({
  templeName: z.string(),
  darshanName: z.string(),
  localDate: z.string(),
  localStart: z.string(),
  demo: z.boolean(),
});
const BookingPayload = Facts.extend({ ref: z.string(), userId: z.uuid().optional() });
const OfferPayload = Facts.extend({
  userId: z.uuid(),
  slotId: z.uuid(),
  holdId: z.uuid(),
  expiresAt: z.iso.datetime({ offset: true }),
});

const deadlineFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

/**
 * Push notifications for booking events (R2, ADR-041), next to the emails. Best effort: PushService never
 * throws, so a push problem can never make the outbox resend an email.
 */
@Injectable()
export class BookingPushHandler implements OnModuleInit {
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(PushService) private readonly push: PushService,
  ) {}

  onModuleInit(): void {
    const booking =
      (kind: "BOOKING_CONFIRMED" | "BOOKING_CANCELLED" | "BOOKING_REMINDER") =>
      async (event: { payload: unknown }) => {
        const p = BookingPayload.safeParse(event.payload);
        // Events written before R2 carry no userId: nothing to send.
        if (!p.success || !p.data.userId) return;
        await this.push.notify(p.data.userId, kind, p.data, `/bookings/${p.data.ref}`);
      };
    this.dispatcher.register(BOOKING_CONFIRMED, booking("BOOKING_CONFIRMED"));
    this.dispatcher.register(BOOKING_CANCELLED, booking("BOOKING_CANCELLED"));
    this.dispatcher.register(BOOKING_REMINDER, booking("BOOKING_REMINDER"));
    this.dispatcher.register(WAITLIST_OFFERED, async (event) => {
      const p = OfferPayload.safeParse(event.payload);
      if (!p.success) return;
      await this.push.notify(
        p.data.userId,
        "WAITLIST_OFFER",
        { ...p.data, deadline: `${deadlineFmt.format(new Date(p.data.expiresAt))} IST` },
        `/book?slot=${p.data.slotId}&hold=${p.data.holdId}`,
      );
    });
  }
}
