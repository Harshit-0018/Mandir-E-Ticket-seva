import { Inject, Injectable } from "@nestjs/common";
import type {
  Announcement,
  AnnouncementInput,
  AnnouncementList,
  PublicAnnouncement,
  TempleStatusNow,
} from "@mds/contracts";
import { and, desc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { LiveBus } from "../../../infra/live/live.module.js";
import { AuditService } from "../../audit/index.js";
import { announcements } from "../infra/schema.js";
import { EmergencyService } from "./emergency.service.js";
import { PauseService } from "./pause.service.js";

type Actor = Pick<Principal, "userId" | "email">;
type Row = typeof announcements.$inferSelect;

const SEVERITY_ORDER = sql`case ${announcements.severity} when 'URGENT' then 0 when 'ADVISORY' then 1 else 2 end`;

/** Temple announcements (M6): drafted by managers, shown on the temple page while in effect. */
@Injectable()
export class AnnouncementService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(LiveBus) private readonly live: LiveBus,
    @Inject(PauseService) private readonly pauses: PauseService,
    @Inject(EmergencyService) private readonly emergencies: EmergencyService,
  ) {}

  async list(templeId: string): Promise<AnnouncementList> {
    const now = this.clock.now();
    const rows = await this.db
      .select()
      .from(announcements)
      .where(
        and(
          eq(announcements.templeId, templeId),
          or(
            isNull(announcements.endsAt),
            gt(announcements.endsAt, new Date(now.getTime() - 30 * 86_400_000)),
          ),
        ),
      )
      .orderBy(desc(announcements.createdAt))
      .limit(100);
    return { items: rows.map(dto) };
  }

  /** Published and in effect now, most severe first. */
  async active(templeId: string): Promise<Announcement[]> {
    const now = this.clock.now();
    const rows = await this.db
      .select()
      .from(announcements)
      .where(
        and(
          eq(announcements.templeId, templeId),
          eq(announcements.status, "PUBLISHED"),
          lte(announcements.startsAt, now),
          or(isNull(announcements.endsAt), gt(announcements.endsAt, now)),
        ),
      )
      .orderBy(SEVERITY_ORDER, desc(announcements.startsAt))
      .limit(20);
    return rows.map(dto);
  }

  /** Announcements and pauses in effect. The crowd module adds its alerts (R3) to make a TempleStatusNow. */
  async statusNow(templeId: string): Promise<Omit<TempleStatusNow, "alerts">> {
    const [items, pauses, emergency] = await Promise.all([
      this.active(templeId),
      this.pauses.active(templeId),
      this.emergencies.publicNow(templeId),
    ]);
    const whole = pauses.find((p) => p.darshanTypeId === null);
    const typePauses: TempleStatusNow["typePauses"] = {};
    for (const p of pauses) {
      if (p.darshanTypeId && !typePauses[p.darshanTypeId]) {
        typePauses[p.darshanTypeId] = { reason: p.reason, until: p.endsAt };
      }
    }
    return {
      emergency,
      announcements: items.map(publicDto),
      pause: whole ? { reason: whole.reason, until: whole.endsAt } : null,
      typePauses,
    };
  }

  async create(
    templeId: string,
    actor: Actor,
    input: AnnouncementInput,
    requestId?: string,
  ): Promise<Announcement> {
    const now = this.clock.now();
    const startsAt = input.startsAt ? new Date(input.startsAt) : now;
    const endsAt = this.checkEnd(startsAt, input.endsAt, now);
    const result = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(announcements)
        .values({
          templeId,
          title: input.title,
          body: input.body,
          severity: input.severity,
          status: input.publish ? "PUBLISHED" : "DRAFT",
          publishedAt: input.publish ? now : null,
          startsAt,
          endsAt,
          createdBy: actor.userId,
        })
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId,
        action: input.publish ? "operations.announcement_published" : "operations.announcement_drafted",
        entity: "announcement",
        entityId: row!.id,
        after: { title: input.title, severity: input.severity },
        requestId,
      });
      return dto(row!);
    });
    if (input.publish) this.live.publish({ templeId, type: "status" });
    return result;
  }

  async update(
    templeId: string,
    actor: Actor,
    id: string,
    input: AnnouncementInput,
    requestId?: string,
  ): Promise<Announcement> {
    const now = this.clock.now();
    const result = await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(announcements)
        .where(and(eq(announcements.id, id), eq(announcements.templeId, templeId)))
        .for("update");
      if (!current) throw new AppException("NOT_FOUND", 404, "Announcement not found");
      if (current.status === "WITHDRAWN") {
        throw new AppException(
          "CONFLICT",
          409,
          "Announcement withdrawn",
          "Create a new announcement instead.",
        );
      }
      const startsAt = input.startsAt ? new Date(input.startsAt) : current.startsAt;
      const endsAt = this.checkEnd(startsAt, input.endsAt, now);
      const publish = current.status === "PUBLISHED" || input.publish;
      const [row] = await tx
        .update(announcements)
        .set({
          title: input.title,
          body: input.body,
          severity: input.severity,
          startsAt,
          endsAt,
          status: publish ? "PUBLISHED" : "DRAFT",
          publishedAt: publish ? (current.publishedAt ?? now) : null,
          updatedAt: now,
        })
        .where(eq(announcements.id, id))
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId,
        action:
          publish && current.status === "DRAFT"
            ? "operations.announcement_published"
            : "operations.announcement_updated",
        entity: "announcement",
        entityId: id,
        before: { title: current.title, severity: current.severity, status: current.status },
        after: { title: input.title, severity: input.severity, status: row!.status },
        requestId,
      });
      return dto(row!);
    });
    this.live.publish({ templeId, type: "status" });
    return result;
  }

  async withdraw(templeId: string, actor: Actor, id: string, requestId?: string): Promise<Announcement> {
    const now = this.clock.now();
    const result = await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(announcements)
        .where(and(eq(announcements.id, id), eq(announcements.templeId, templeId)))
        .for("update");
      if (!current) throw new AppException("NOT_FOUND", 404, "Announcement not found");
      if (current.status === "WITHDRAWN") return dto(current);
      const [row] = await tx
        .update(announcements)
        .set({ status: "WITHDRAWN", publishedAt: current.publishedAt ?? now, updatedAt: now })
        .where(eq(announcements.id, id))
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "operations.announcement_withdrawn",
        entity: "announcement",
        entityId: id,
        before: { title: current.title, status: current.status },
        requestId,
      });
      return dto(row!);
    });
    this.live.publish({ templeId, type: "status" });
    return result;
  }

  private checkEnd(startsAt: Date, endsAtIso: string | null, now: Date): Date | null {
    if (!endsAtIso) return null;
    const endsAt = new Date(endsAtIso);
    if (endsAt <= startsAt || endsAt <= now) {
      throw new AppException("VALIDATION_FAILED", 400, "Invalid end time", undefined, [
        { path: "endsAt", message: "Must be in the future and after the start" },
      ]);
    }
    return endsAt;
  }
}

function dto(a: Row): Announcement {
  return {
    id: a.id,
    title: a.title,
    body: a.body,
    severity: a.severity as Announcement["severity"],
    status: a.status as Announcement["status"],
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt?.toISOString() ?? null,
    publishedAt: a.publishedAt?.toISOString() ?? null,
    createdAt: a.createdAt.toISOString(),
  };
}

function publicDto(a: Announcement): PublicAnnouncement {
  return {
    id: a.id,
    title: a.title,
    body: a.body,
    severity: a.severity,
    startsAt: a.startsAt,
    endsAt: a.endsAt,
  };
}
