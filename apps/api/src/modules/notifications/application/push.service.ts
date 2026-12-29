import { DeliveryDeferred } from "../../../infra/delivery-deferred.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { PushData, RegisterPushDevice, SupportedLocale } from "@mds/contracts";
import { and, eq, inArray, sql } from "drizzle-orm";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { pushDevices } from "../infra/schema.js";
import { PUSH_SENDER, type PushSender } from "./push-sender.js";
import { type PushFacts, pushCopy } from "./push-templates.js";

/** At most this many phones per account receive notifications (oldest dropped). */
const MAX_DEVICES = 10;

/**
 * Push notifications (R2, ADR-041): phones register their Expo token; booking events are sent to every phone
 * of the account, in that phone's language. Best effort: a failed push never blocks a booking or an email.
 */
@Injectable()
export class PushService {
  private readonly log = new Logger(PushService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(PUSH_SENDER) private readonly sender: PushSender,
  ) {}

  /** Adds (or moves) a phone to this account. Idempotent. */
  async register(userId: string, body: RegisterPushDevice): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .insert(pushDevices)
        .values({ userId, token: body.token, platform: body.platform, locale: body.locale })
        .onConflictDoUpdate({
          target: pushDevices.token,
          set: { userId, platform: body.platform, locale: body.locale, lastSeenAt: sql`now()` },
        });
      await tx.execute(sql`
        delete from push_devices where user_id = ${userId} and id not in (
          select id from push_devices where user_id = ${userId} order by last_seen_at desc limit ${MAX_DEVICES})`);
    });
  }

  /** Stops notifications to this phone for this account. */
  async unregister(userId: string, token: string): Promise<void> {
    await this.db
      .delete(pushDevices)
      .where(and(eq(pushDevices.userId, userId), eq(pushDevices.token, token)));
  }

  /** Personal-data export: the phones, without their tokens. */
  async devicesForExport(userId: string) {
    const rows = await this.db
      .select({
        platform: pushDevices.platform,
        locale: pushDevices.locale,
        createdAt: pushDevices.createdAt,
      })
      .from(pushDevices)
      .where(eq(pushDevices.userId, userId));
    return rows.map((r) => ({
      platform: r.platform as "android" | "ios",
      language: r.locale as SupportedLocale,
      registeredAt: r.createdAt.toISOString(),
    }));
  }

  /** Account deletion: forget every phone, inside the deletion transaction. */
  async removeAllForUser(tx: Tx, userId: string): Promise<void> {
    await tx.delete(pushDevices).where(eq(pushDevices.userId, userId));
  }

  async deviceCount(userId: string): Promise<number> {
    const [r] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(pushDevices)
      .where(eq(pushDevices.userId, userId));
    return r?.n ?? 0;
  }

  /** Sends one kind of notification to all of a user's phones. Retry explicit deferrals via the outbox. */
  async notify(
    userId: string,
    kind: Exclude<PushData["kind"], "CROWD_ALERT" | "EMERGENCY" | "CROWD_LOW">,
    facts: PushFacts,
    path: string,
  ): Promise<number> {
    return this.deliver([userId], kind, (locale) => pushCopy(kind, locale, facts), path, true);
  }

  /**
   * Sends a notification with ready-made text (per language) to every phone of these accounts, e.g. a crowd
   * alert to everyone booked at a temple (R3). Never throws. Returns phones reached.
   */
  async notifyUsers(
    userIds: string[],
    kind: PushData["kind"],
    text: (locale: SupportedLocale) => { title: string; body: string },
    path: string,
  ): Promise<number> {
    return this.deliver(userIds, kind, text, path);
  }

  private async deliver(
    userIds: string[],
    kind: PushData["kind"],
    text: (locale: SupportedLocale) => { title: string; body: string },
    path: string,
    retryDeferred = false,
  ): Promise<number> {
    if (!userIds.length) return 0;
    try {
      const devices = await this.db
        .select({ token: pushDevices.token, locale: pushDevices.locale })
        .from(pushDevices)
        .where(inArray(pushDevices.userId, [...new Set(userIds)]));
      if (!devices.length) return 0;
      const messages = devices.map((d) => ({
        to: d.token,
        ...text(d.locale as SupportedLocale),
        data: { kind, path },
      }));
      const results = await this.sender.send(messages);
      const gone = devices.filter((_, i) => results[i]?.deviceGone).map((d) => d.token);
      if (gone.length) await this.db.delete(pushDevices).where(inArray(pushDevices.token, gone));
      const failed = results.filter((r) => !r.ok && !r.deviceGone);
      if (failed.length) this.log.warn(`Push ${kind}: ${failed.length} not delivered`);
      return results.filter((r) => r.ok).length;
    } catch (error) {
      if (retryDeferred && error instanceof DeliveryDeferred) throw error;
      this.log.warn(`Push ${kind} not sent`);
      return 0;
    }
  }
}
