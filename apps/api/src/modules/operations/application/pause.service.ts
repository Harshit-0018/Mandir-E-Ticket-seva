import { Inject, Injectable } from "@nestjs/common";
import type { BookingPause, BookingPauseList, CreatePauseBody, PublicPause } from "@mds/contracts";
import { and, desc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { LiveBus } from "../../../infra/live/live.module.js";
import { AuditService } from "../../audit/index.js";
import { darshanTypes } from "../../scheduling/infra/schema.js";
import { bookingPauses } from "../infra/schema.js";

type Actor = Pick<Principal, "userId" | "email">;
type Row = typeof bookingPauses.$inferSelect;

/** In effect at `at`: started, not ended, not lifted. */
const inEffect = (at: Date) =>
  and(
    lte(bookingPauses.startsAt, at),
    or(isNull(bookingPauses.endsAt), gt(bookingPauses.endsAt, at)),
    isNull(bookingPauses.liftedAt),
  );

/**
 * Booking pauses (M6). Ops staff stop new holds and confirmations for a darshan type, or the whole temple,
 * immediately or for a planned window. Existing bookings and passes are untouched.
 */
@Injectable()
export class PauseService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(LiveBus) private readonly live: LiveBus,
  ) {}

  async list(templeId: string): Promise<BookingPauseList> {
    const now = this.clock.now();
    const rows = await this.db
      .select({ p: bookingPauses, typeName: darshanTypes.nameEn })
      .from(bookingPauses)
      .leftJoin(darshanTypes, eq(darshanTypes.id, bookingPauses.darshanTypeId))
      .where(
        and(
          eq(bookingPauses.templeId, templeId),
          // Current and upcoming, plus anything that ended or was lifted in the last 7 days.
          or(
            isNull(bookingPauses.endsAt),
            gt(bookingPauses.endsAt, new Date(now.getTime() - 7 * 86_400_000)),
          ),
        ),
      )
      .orderBy(desc(bookingPauses.startsAt))
      .limit(100);
    return { items: rows.map((r) => dto(r.p, r.typeName)) };
  }

  async active(templeId: string): Promise<BookingPause[]> {
    const rows = await this.db
      .select({ p: bookingPauses, typeName: darshanTypes.nameEn })
      .from(bookingPauses)
      .leftJoin(darshanTypes, eq(darshanTypes.id, bookingPauses.darshanTypeId))
      .where(and(eq(bookingPauses.templeId, templeId), inEffect(this.clock.now())))
      .orderBy(desc(bookingPauses.startsAt));
    return rows.map((r) => dto(r.p, r.typeName));
  }

  async create(
    templeId: string,
    actor: Actor,
    body: CreatePauseBody,
    requestId?: string,
  ): Promise<BookingPause> {
    const now = this.clock.now();
    const startsAt = body.startsAt ? new Date(body.startsAt) : now;
    const endsAt = body.endsAt ? new Date(body.endsAt) : null;
    if (endsAt && endsAt <= now) {
      throw new AppException("VALIDATION_FAILED", 400, "End is in the past", undefined, [
        { path: "endsAt", message: "Must be in the future" },
      ]);
    }
    if (endsAt && endsAt <= startsAt) {
      throw new AppException("VALIDATION_FAILED", 400, "End must be after start", undefined, [
        { path: "endsAt", message: "Must be after the start" },
      ]);
    }
    const result = await this.db.transaction(async (tx) => {
      let typeName: string | null = null;
      if (body.darshanTypeId) {
        const [t] = await tx
          .select({ name: darshanTypes.nameEn })
          .from(darshanTypes)
          .where(and(eq(darshanTypes.id, body.darshanTypeId), eq(darshanTypes.templeId, templeId)));
        if (!t) throw new AppException("NOT_FOUND", 404, "Darshan type not found");
        typeName = t.name;
      }
      const [row] = await tx
        .insert(bookingPauses)
        .values({
          templeId,
          darshanTypeId: body.darshanTypeId,
          startsAt,
          endsAt,
          reason: body.reason,
          createdBy: actor.userId,
        })
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "operations.bookings_paused",
        entity: "booking_pause",
        entityId: row!.id,
        after: {
          darshanTypeId: body.darshanTypeId,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt?.toISOString() ?? null,
          reason: body.reason,
        },
        requestId,
      });
      return dto(row!, typeName);
    });
    this.live.publish({ templeId, type: "status" });
    return result;
  }

  async lift(templeId: string, actor: Actor, pauseId: string, requestId?: string): Promise<BookingPause> {
    const now = this.clock.now();
    const result = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(bookingPauses)
        .set({ liftedAt: now, liftedBy: actor.userId })
        .where(
          and(
            eq(bookingPauses.id, pauseId),
            eq(bookingPauses.templeId, templeId),
            isNull(bookingPauses.liftedAt),
          ),
        )
        .returning();
      if (!row)
        throw new AppException("NOT_FOUND", 404, "Pause not found", "It may have been lifted already.");
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "operations.bookings_resumed",
        entity: "booking_pause",
        entityId: row.id,
        before: { reason: row.reason },
        requestId,
      });
      const [t] = row.darshanTypeId
        ? await tx
            .select({ name: darshanTypes.nameEn })
            .from(darshanTypes)
            .where(eq(darshanTypes.id, row.darshanTypeId))
        : [];
      return dto(row, t?.name ?? null);
    });
    this.live.publish({ templeId, type: "status" });
    return result;
  }

  /** The pause that blocks booking this darshan type now, if any (temple-wide first). */
  async blocking(
    db: Database | Tx,
    templeId: string,
    darshanTypeId: string,
    at: Date,
  ): Promise<PublicPause | null> {
    const [row] = await db
      .select()
      .from(bookingPauses)
      .where(
        and(
          eq(bookingPauses.templeId, templeId),
          inEffect(at),
          or(isNull(bookingPauses.darshanTypeId), eq(bookingPauses.darshanTypeId, darshanTypeId)),
        ),
      )
      .orderBy(sql`${bookingPauses.darshanTypeId} is not null`, desc(bookingPauses.startsAt))
      .limit(1);
    return row ? { reason: row.reason, until: row.endsAt?.toISOString() ?? null } : null;
  }

  /** Throws TEMPLE_PAUSED (409) when bookings for this darshan type are paused. */
  async assertBookable(tx: Tx, templeId: string, darshanTypeId: string, at: Date): Promise<void> {
    const p = await this.blocking(tx, templeId, darshanTypeId, at);
    if (p) {
      throw new AppException(
        "TEMPLE_PAUSED",
        409,
        "Bookings are paused",
        p.until
          ? `${p.reason} Bookings reopen at ${istTime(p.until)}.`
          : `${p.reason} Please check back later.`,
      );
    }
  }
}

function istTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

function dto(p: Row, typeName: string | null): BookingPause {
  return {
    id: p.id,
    darshanTypeId: p.darshanTypeId,
    darshanTypeName: typeName,
    startsAt: p.startsAt.toISOString(),
    endsAt: p.endsAt?.toISOString() ?? null,
    reason: p.reason,
    createdAt: p.createdAt.toISOString(),
    liftedAt: p.liftedAt?.toISOString() ?? null,
  };
}
