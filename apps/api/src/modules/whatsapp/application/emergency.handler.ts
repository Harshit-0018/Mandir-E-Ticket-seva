import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { TEMPLE_EMERGENCY_ENDED, TEMPLE_EMERGENCY_STARTED, TempleEmergencyPayload } from "@mds/contracts";
import { and, gt, inArray, sql } from "drizzle-orm";
import { ENV } from "../../../config/config.module.js";
import { type Env, whatsappEnabled } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { BookingService } from "../../booking/index.js";
import { emergencyCopy } from "../../notifications/index.js";
import { EmergencyService } from "../../operations/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import type { WaLocale } from "../domain/messages.js";
import { whatsappLinks, whatsappSessions } from "../infra/schema.js";
import { WhatsappGraphClient } from "./graph.client.js";

/**
 * Emergency mode on WhatsApp (ADR-049): devotees booked at the temple today whose linked number wrote to us in
 * the last 24 hours get the message. Only that free customer-service window is used: no paid templates and
 * nothing sent to people who have not written to us.
 */
@Injectable()
export class WhatsappEmergencyHandler implements OnModuleInit {
  private readonly log = new Logger(WhatsappEmergencyHandler.name);
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(BookingService) private readonly bookings: BookingService,
    @Inject(EmergencyService) private readonly emergencies: EmergencyService,
    @Inject(WhatsappGraphClient) private readonly graph: WhatsappGraphClient,
  ) {}

  onModuleInit(): void {
    this.dispatcher.register(TEMPLE_EMERGENCY_STARTED, (e) => this.notify(e.payload, "start"), "whatsapp");
    this.dispatcher.register(TEMPLE_EMERGENCY_ENDED, (e) => this.notify(e.payload, "end"), "whatsapp");
  }

  private async notify(raw: unknown, phase: "start" | "end"): Promise<void> {
    if (!whatsappEnabled(this.env)) return;
    const parsed = TempleEmergencyPayload.safeParse(raw);
    if (!parsed.success) return;
    const p = parsed.data;
    try {
      const ids = await this.bookings.bookersOn(p.templeId, p.localDate);
      if (ids.length === 0) return;
      const chats = await this.db
        .select({ waId: whatsappLinks.waId, locale: whatsappSessions.locale })
        .from(whatsappLinks)
        .innerJoin(whatsappSessions, sql`${whatsappSessions.waId} = ${whatsappLinks.waId}`)
        .where(
          and(
            inArray(whatsappLinks.userId, ids),
            gt(whatsappSessions.updatedAt, sql`now() - interval '23 hours'`),
          ),
        );
      const web = this.env.WEB_URL.replace(/\/$/, "");
      let sent = 0;
      for (const c of chats) {
        const locale = c.locale as WaLocale;
        const link = `${web}${locale === "en" ? "" : `/${locale}`}/temples/${p.templeSlug}`;
        const { title, body } = emergencyCopy(
          locale,
          { templeName: p.templeName, message: p.message, demo: p.demo, link },
          phase,
        );
        try {
          await this.graph.text(c.waId, `*${title}*\n${body}\n${link}`);
          sent += 1;
        } catch {
          // One failed chat must not stop the others.
        }
      }
      if (phase === "start") await this.emergencies.addNotified(p.emergencyId, "whatsapp", sent);
    } catch (err) {
      this.log.warn(
        `WhatsApp emergency messages failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
