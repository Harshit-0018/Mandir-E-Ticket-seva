import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { AppException } from "../../../common/app-exception.js";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { UserLifecycleService } from "../../identity/index.js";
import { EMAIL_SENDER, type EmailSender, waitlistOfferEmail } from "../../notifications/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import { WAITLIST_OFFERED } from "./waitlist.service.js";

const Payload = z.object({
  userId: z.uuid(),
  slotId: z.uuid(),
  holdId: z.uuid(),
  expiresAt: z.iso.datetime({ offset: true }),
  templeName: z.string(),
  darshanName: z.string(),
  localDate: z.string(),
  localStart: z.string(),
  localEnd: z.string(),
  pax: z.number().int(),
  demo: z.boolean(),
});

const deadlineFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

/** Emails a waitlist offer. The address is read at send time, so deleted accounts are never emailed. */
@Injectable()
export class WaitlistEmailHandler implements OnModuleInit {
  private readonly log = new Logger(WaitlistEmailHandler.name);

  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(ENV) private readonly env: Env,
    @Inject(UserLifecycleService) private readonly users: UserLifecycleService,
  ) {}

  onModuleInit(): void {
    this.dispatcher.register(WAITLIST_OFFERED, async (event) => {
      const p = Payload.parse(event.payload);
      let to: string;
      try {
        to = (await this.users.profile(p.userId)).email;
      } catch (err) {
        if (err instanceof AppException && err.status === 404) {
          this.log.log(`Waitlist offer ${event.aggregateId}: account deleted, no email sent`);
          return;
        }
        throw err;
      }
      const base = this.env.WEB_URL.replace(/\/$/, "");
      await this.email.send(
        waitlistOfferEmail(to, {
          ...p,
          link: `${base}/book?slot=${p.slotId}&hold=${p.holdId}`,
          deadline: `${deadlineFmt.format(new Date(p.expiresAt))} IST`,
        }),
      );
    });
  }
}
