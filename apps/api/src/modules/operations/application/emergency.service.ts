import { Inject, Injectable } from "@nestjs/common";
import {
  type EndEmergencyBody,
  type PublicEmergency,
  type StartEmergencyBody,
  TEMPLE_EMERGENCY_ENDED,
  TEMPLE_EMERGENCY_STARTED,
  type TempleEmergency,
  type TempleEmergencyList,
  type TempleEmergencyPayload,
} from "@mds/contracts";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { LiveBus } from "../../../infra/live/live.module.js";
import { AuditService } from "../../audit/index.js";
import { users } from "../../identity/infra/schema.js";
import { OutboxWriter } from "../../outbox/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { bookingPauses, templeEmergencies } from "../infra/schema.js";

type Actor = Pick<Principal, "userId" | "email">;
type Row = typeof templeEmergencies.$inferSelect;
export type EmergencyChannel = "push" | "email" | "whatsapp";

const todayIst = (now: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

/**
 * Emergency mode (ADR-049). Starting it, in one transaction: a whole-temple booking pause with the message as
 * its reason, the emergency record, an audit entry and an outbox event that tells today's devotees. Ending it
 * lifts that pause and tells them bookings are open again. Existing bookings and passes are never touched.
 */
@Injectable()
export class EmergencyService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(LiveBus) private readonly live: LiveBus,
  ) {}

  async list(templeId: string): Promise<TempleEmergencyList> {
    const starter = alias(users, "starter");
    const ender = alias(users, "ender");
    const rows = await this.db
      .select({ e: templeEmergencies, startedBy: starter.email, endedBy: ender.email })
      .from(templeEmergencies)
      .innerJoin(starter, eq(starter.id, templeEmergencies.startedBy))
      .leftJoin(ender, eq(ender.id, templeEmergencies.endedBy))
      .where(eq(templeEmergencies.templeId, templeId))
      .orderBy(desc(templeEmergencies.startedAt))
      .limit(10);
    const items = rows.map((r) => dto(r.e, r.startedBy, r.endedBy));
    return { current: items.find((e) => e.endedAt === null) ?? null, recent: items.filter((e) => e.endedAt) };
  }

  async current(templeId: string): Promise<TempleEmergency | null> {
    return (await this.list(templeId)).current;
  }

  async publicNow(templeId: string): Promise<PublicEmergency | null> {
    const [row] = await this.db
      .select({ message: templeEmergencies.message, startedAt: templeEmergencies.startedAt })
      .from(templeEmergencies)
      .where(and(eq(templeEmergencies.templeId, templeId), isNull(templeEmergencies.endedAt)));
    return row ? { message: row.message, startedAt: row.startedAt.toISOString() } : null;
  }

  async start(
    templeId: string,
    actor: Actor,
    body: StartEmergencyBody,
    requestId?: string,
  ): Promise<TempleEmergency> {
    const now = this.clock.now();
    const id = await this.db.transaction(async (tx) => {
      const [active] = await tx
        .select({ id: templeEmergencies.id })
        .from(templeEmergencies)
        .where(and(eq(templeEmergencies.templeId, templeId), isNull(templeEmergencies.endedAt)))
        .for("update");
      if (active) throw new AppException("CONFLICT", 409, "Emergency mode is already on for this temple");
      const [pause] = await tx
        .insert(bookingPauses)
        .values({ templeId, startsAt: now, reason: body.message, createdBy: actor.userId })
        .returning({ id: bookingPauses.id });
      const [row] = await tx
        .insert(templeEmergencies)
        .values({
          templeId,
          message: body.message,
          pauseId: pause!.id,
          startedBy: actor.userId,
          startedAt: now,
        })
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "operations.emergency_started",
        entity: "temple_emergency",
        entityId: row!.id,
        after: { message: body.message, pauseId: pause!.id },
        requestId,
      });
      await this.enqueue(tx, TEMPLE_EMERGENCY_STARTED, templeId, row!.id, body.message, now);
      return row!.id;
    });
    this.live.publish({ templeId, type: "status" });
    return this.byId(templeId, id);
  }

  async end(
    templeId: string,
    actor: Actor,
    emergencyId: string,
    body: EndEmergencyBody,
    requestId?: string,
  ): Promise<TempleEmergency> {
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(templeEmergencies)
        .set({ endedAt: now, endedBy: actor.userId, endMessage: body.message ?? null })
        .where(
          and(
            eq(templeEmergencies.id, emergencyId),
            eq(templeEmergencies.templeId, templeId),
            isNull(templeEmergencies.endedAt),
          ),
        )
        .returning();
      if (!row) throw new AppException("NOT_FOUND", 404, "No active emergency with this id");
      await tx
        .update(bookingPauses)
        .set({ liftedAt: now, liftedBy: actor.userId })
        .where(and(eq(bookingPauses.id, row.pauseId), isNull(bookingPauses.liftedAt)));
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "operations.emergency_ended",
        entity: "temple_emergency",
        entityId: row.id,
        after: { endMessage: body.message ?? null },
        requestId,
      });
      await this.enqueue(tx, TEMPLE_EMERGENCY_ENDED, templeId, row.id, body.message ?? "", now);
    });
    this.live.publish({ templeId, type: "status" });
    return this.byId(templeId, emergencyId);
  }

  /** Called by the notification handlers as messages go out (counts only the start). */
  async addNotified(emergencyId: string, channel: EmergencyChannel, n: number): Promise<void> {
    if (n <= 0) return;
    const col =
      channel === "push"
        ? templeEmergencies.notifiedPush
        : channel === "email"
          ? templeEmergencies.notifiedEmail
          : templeEmergencies.notifiedWhatsapp;
    const key =
      channel === "push" ? "notifiedPush" : channel === "email" ? "notifiedEmail" : "notifiedWhatsapp";
    await this.db
      .update(templeEmergencies)
      .set({ [key]: sql`${col} + ${n}` })
      .where(eq(templeEmergencies.id, emergencyId));
  }

  private async byId(templeId: string, id: string): Promise<TempleEmergency> {
    const all = await this.list(templeId);
    const found = [all.current, ...all.recent].find((e) => e?.id === id);
    if (!found) throw new AppException("NOT_FOUND", 404, "Emergency not found");
    return found;
  }

  private async enqueue(tx: Tx, eventType: string, templeId: string, id: string, message: string, now: Date) {
    const [t] = await tx
      .select({ slug: temples.slug, name: temples.name, mode: temples.bookingMode })
      .from(temples)
      .where(eq(temples.id, templeId));
    const payload: TempleEmergencyPayload = {
      emergencyId: id,
      templeId,
      templeSlug: t!.slug,
      templeName: t!.name,
      message,
      localDate: todayIst(now),
      demo: t!.mode === "DEMO",
    };
    await this.outbox.enqueue(tx, {
      eventType,
      aggregateType: "temple_emergency",
      aggregateId: id,
      templeId,
      payload,
    });
  }
}

function dto(r: Row, startedBy: string, endedBy: string | null): TempleEmergency {
  return {
    id: r.id,
    message: r.message,
    startedAt: r.startedAt.toISOString(),
    startedBy,
    endedAt: r.endedAt?.toISOString() ?? null,
    endedBy: r.endedAt ? (endedBy ?? "staff") : null,
    endMessage: r.endMessage,
    notified: { push: r.notifiedPush, email: r.notifiedEmail, whatsapp: r.notifiedWhatsapp },
  };
}
