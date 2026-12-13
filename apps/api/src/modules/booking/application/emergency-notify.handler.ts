import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import {
  type SupportedLocale,
  TEMPLE_EMERGENCY_ENDED,
  TEMPLE_EMERGENCY_STARTED,
  TempleEmergencyPayload,
} from "@mds/contracts";
import { and, inArray, isNull } from "drizzle-orm";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { users } from "../../identity/infra/schema.js";
import {
  EMAIL_SENDER,
  type EmailSender,
  emergencyCopy,
  emergencyEmail,
  PushService,
} from "../../notifications/index.js";
import { EmergencyService } from "../../operations/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import { BookingService } from "./booking.service.js";

/**
 * Emergency mode (ADR-049): everyone with a confirmed booking at the temple today gets an app notification and
 * an email, in their language. Best effort and never throws, so the outbox never repeats messages.
 */
@Injectable()
export class EmergencyNotifyHandler implements OnModuleInit {
  private readonly log = new Logger(EmergencyNotifyHandler.name);
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(PushService) private readonly push: PushService,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(BookingService) private readonly bookings: BookingService,
    @Inject(EmergencyService) private readonly emergencies: EmergencyService,
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    this.dispatcher.register(TEMPLE_EMERGENCY_STARTED, (e) => this.notify(e.payload, "start"));
    this.dispatcher.register(TEMPLE_EMERGENCY_ENDED, (e) => this.notify(e.payload, "end"));
  }

  private async notify(raw: unknown, phase: "start" | "end"): Promise<void> {
    const parsed = TempleEmergencyPayload.safeParse(raw);
    if (!parsed.success) return;
    const p = parsed.data;
    try {
      const ids = await this.bookings.bookersOn(p.templeId, p.localDate);
      if (ids.length === 0) return;
      const web = this.env.WEB_URL.replace(/\/$/, "");
      const facts = (locale: SupportedLocale) => ({
        templeName: p.templeName,
        message: p.message,
        demo: p.demo,
        link: `${web}${locale === "en" ? "" : `/${locale}`}/temples/${p.templeSlug}`,
      });
      const pushed = await this.push.notifyUsers(
        ids,
        "EMERGENCY",
        (locale) => emergencyCopy(locale, facts(locale), phase),
        `/temples/${p.templeSlug}`,
      );
      const people = await this.db
        .select({ email: users.email, locale: users.preferredLocale })
        .from(users)
        .where(and(inArray(users.id, ids), isNull(users.deletedAt)));
      let mailed = 0;
      for (const u of people) {
        const locale = (u.locale ?? "en") as SupportedLocale;
        try {
          await this.email.send({ to: u.email, ...emergencyEmail(locale, facts(locale), phase) });
          mailed += 1;
        } catch (err) {
          this.log.warn(`Emergency email not sent: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if (phase === "start") {
        await this.emergencies.addNotified(p.emergencyId, "push", pushed);
        await this.emergencies.addNotified(p.emergencyId, "email", mailed);
      }
    } catch (err) {
      this.log.warn(`Emergency notifications failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
