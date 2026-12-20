import { Inject, Injectable } from "@nestjs/common";
import { IdempotencyKey, type QueueChange, type QueueGate, type DemoBoard } from "@mds/contracts";
import { and, eq, sql, isNull, asc, gt, or, isNotNull, getTableColumns } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { EmergencyService, PauseService } from "../../operations/index.js";
import { istToday } from "../../scheduling/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { users } from "../../identity/infra/schema.js";
import { slots } from "../../scheduling/infra/schema.js";
import { bookings as b, demoQueue as q } from "../infra/schema.js";
import { board, status } from "../domain/demo-queue.js";
import { IdempotencyService } from "./idempotency.service.js";

function conflict(): never {
  throw new AppException("CONFLICT", 409, "Queue changed. Refresh and check the current demo token.");
}
@Injectable()
export class DemoQueueService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(IdempotencyService) private readonly keys: IdempotencyService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EmergencyService) private readonly emergency: EmergencyService,
    @Inject(PauseService) private readonly pauses: PauseService,
  ) {}
  private async check(db: Database | Tx, id: string) {
    const [t] = await db
      .select({ mode: temples.bookingMode, status: temples.status })
      .from(temples)
      .where(eq(temples.id, id));
    if (t?.mode !== "DEMO" || t.status !== "ACTIVE")
      throw new AppException("NOT_FOUND", 404, "Demo queue unavailable");
    return (
      !!(await this.emergency.publicNow(id)) || (await this.pauses.active(id)).some((p) => !p.darshanTypeId)
    );
  }
  private valid(now: Date) {
    return and(
      eq(b.status, "CONFIRMED"),
      eq(b.admitted, 0),
      eq(b.localDate, istToday(now)),
      eq(slots.status, "OPEN"),
      gt(slots.endsAt, now),
    );
  }
  private async booking(db: Database | Tx, ref: string, userId: string, now: Date, lock = false) {
    const query = db
      .select({ id: b.id, templeId: b.templeId, pax: b.pax })
      .from(b)
      .innerJoin(slots, eq(slots.id, b.slotId))
      .where(and(eq(b.ref, ref), eq(b.userId, userId), this.valid(now)));
    const [ticket] = await (lock ? query.for("share") : query);
    if (!ticket) throw new AppException("NOT_FOUND", 404, "Booking unavailable");
    return ticket;
  }
  private rows(db: Database | Tx, id: string, day: string, now: Date, lock = false) {
    const query = db
      .select(getTableColumns(q))
      .from(q)
      .innerJoin(b, eq(b.id, q.bookingId))
      .innerJoin(slots, eq(slots.id, b.slotId))
      .where(
        and(
          eq(q.templeId, id),
          eq(q.day, day),
          or(isNotNull(q.servedAt), isNotNull(q.leftAt), this.valid(now)),
        ),
      )
      .orderBy(asc(q.number));
    return lock ? query.for("update") : query;
  }
  async read(target: string, userId?: string): Promise<DemoBoard> {
    const now = this.clock.now(),
      day = istToday(now);
    const ticket = userId ? await this.booking(this.db, target, userId, now) : undefined;
    const id = ticket?.templeId ?? target;
    const paused = await this.check(this.db, id);
    return board(await this.rows(this.db, id, day, now), day, now, paused, userId, ticket?.id);
  }
  async change(target: string, p: Principal, key: string | undefined, body: QueueChange | QueueGate) {
    const parsed = IdempotencyKey.safeParse(key);
    if (!parsed.success) throw new AppException("VALIDATION_FAILED", 400, "Idempotency-Key required");
    return (
      await this.keys.run(p.userId, "demo-queue/" + target, parsed.data, body, 200, async (tx) => {
        if (body.action === "join") {
          const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.id, p.userId), isNull(users.deletedAt)))
            .for("share");
          if (!user) conflict();
        }
        const visitor = body.action === "join" || body.action === "leave";
        const id = visitor ? (await this.booking(tx, target, p.userId, this.clock.now())).templeId : target;
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"demo-queue/" + id},0))`);
        if ((await this.check(tx, id)) && body.action !== "leave")
          throw new AppException("TEMPLE_PAUSED", 409, "Queue paused");
        const now = this.clock.now(),
          day = istToday(now);
        const ticket = visitor ? await this.booking(tx, target, p.userId, now, true) : undefined;
        if (ticket && ticket.templeId !== id) conflict();
        const rows = await this.rows(tx, id, day, now, true);
        const current = board(rows, day, now, false, p.userId, ticket?.id);
        let number: number;
        if (body.action === "join") {
          if (
            !ticket ||
            current.mine?.state === "SERVED" ||
            current.mine?.state === "WAITING" ||
            current.mine?.state === "CALLED" ||
            rows.length >= 1000
          )
            conflict();
          if (current.mine?.state === "EXPIRED")
            await tx.update(q).set({ leftAt: now }).where(eq(q.id, current.mine.ticket));
          const [last] = await tx
            .select({ n: sql<number>`coalesce(max(${q.number}),0)` })
            .from(q)
            .where(and(eq(q.templeId, id), eq(q.day, day)));
          number = Number(last?.n ?? 0) + 1;
          if (number > 1000) conflict();
          await tx
            .insert(q)
            .values({
              day,
              templeId: id,
              userId: p.userId,
              number,
              joinedAt: now,
              pax: ticket.pax,
              bookingId: ticket.id,
            });
        } else {
          const row =
            body.action === "call"
              ? rows.find((r) => r.number === body.number)
              : rows.find((r) => r.id === body.ticket);
          if (!row) conflict();
          number = row.number;
          if (body.action === "leave") {
            if (row.bookingId !== ticket?.id || row.userId !== p.userId || row.leftAt || row.servedAt)
              conflict();
            await tx.update(q).set({ leftAt: now }).where(eq(q.id, row.id));
          } else if (body.action === "call") {
            if (body.day !== day || current.called !== null || current.next !== row.number) conflict();
            await tx.update(q).set({ calledAt: now }).where(eq(q.id, row.id));
          } else {
            if (status(row, now) !== "CALLED" || row.number !== current.called) conflict();
            await tx.update(q).set({ servedAt: now }).where(eq(q.id, row.id));
          }
        }
        await this.audit.record(tx, {
          actor: p,
          templeId: id,
          entity: "demo_queue",
          entityId: id,
          action: "demo_queue." + body.action,
          after: { day, number },
        });
        return { ok: true as const };
      })
    ).body;
  }
  async exportForUser(userId: string) {
    const rows = await this.db.select().from(q).where(eq(q.userId, userId));
    return rows.map((r) => ({
      templeId: r.templeId,
      day: r.day,
      number: r.number,
      pax: r.pax,
      joinedAt: r.joinedAt.toISOString(),
      calledAt: r.calledAt?.toISOString() ?? null,
      servedAt: r.servedAt?.toISOString() ?? null,
      leftAt: r.leftAt?.toISOString() ?? null,
    }));
  }
  async remove(tx: Tx, userId: string) {
    await tx
      .update(q)
      .set({
        userId: null,
        bookingId: null,
        leftAt: sql`case when ${q.servedAt} is null then coalesce(${q.leftAt},now()) else null end`,
      })
      .where(eq(q.userId, userId));
  }
}
