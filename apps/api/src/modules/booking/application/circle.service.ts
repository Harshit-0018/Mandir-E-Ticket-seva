import { createHash, randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { CircleState, CircleExport, type CircleAction, type CirclePlan } from "@mds/contracts";
import { eq, and, gt, inArray, isNull, asc, lt } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { users } from "../../identity/infra/schema.js";
import { slots } from "../../scheduling/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";
import { circles as c, circleMembers as m, bookings as b } from "../infra/schema.js";
import { DemoQueueService } from "./demo-queue.service.js";

const digest = (code: string) => createHash("sha256").update(code).digest("hex");
function conflict(): never {
  throw new AppException("CONFLICT", 409, "Refresh the circle and check the invitation, nickname or trip.");
}
const revoke = { invite: null, expires: null };
type Member = typeof m.$inferSelect;
type Group = typeof c.$inferSelect;

@Injectable()
export class CircleService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(DemoQueueService) private readonly queue: DemoQueueService,
  ) {}

  private async membership(db: Tx | Database, user: string) {
    const [row] = await db
      .select({ group: c, member: m })
      .from(m)
      .innerJoin(c, eq(m.circle, c.id))
      .where(eq(m.userId, user));
    return row;
  }
  private profile(row: Member, g: Group) {
    const fresh = row.at && this.clock.now().getTime() - row.at.getTime() < 12 * 3600000;
    return {
      alias: row.alias,
      organiser: g.owner === row.userId,
      answer: row.answer,
      rest: row.rest,
      suggestion: row.suggestion,
      signal: fresh ? row.signal : "none",
      at: fresh ? row.at?.toISOString() : null,
    };
  }
  async exportForUser(user: string) {
    const row = await this.membership(this.db, user);
    return row
      ? CircleExport.parse({
          ...this.profile(row.member, row.group),
          signal: row.member.signal,
          at: row.member.at?.toISOString() ?? null,
          meeting: row.group.meeting,
          plan: row.group.plan,
          sharedRef: row.member.sharedRef,
        })
      : null;
  }
  private async visit(db: Tx | Database, user: string, ref: string) {
    const [row] = await db
      .select({
        name: temples.name,
        mode: temples.bookingMode,
        starts: slots.startsAt,
        ends: slots.endsAt,
        pax: b.pax,
      })
      .from(b)
      .innerJoin(slots, eq(slots.id, b.slotId))
      .innerJoin(temples, eq(temples.id, b.templeId))
      .where(
        and(
          eq(b.userId, user),
          eq(b.ref, ref),
          eq(b.status, "CONFIRMED"),
          lt(b.admitted, b.pax),
          eq(slots.status, "OPEN"),
          gt(slots.endsAt, this.clock.now()),
          eq(temples.directoryVisible, true),
          eq(temples.status, "ACTIVE"),
        ),
      );
    if (!row) return null;
    return {
      name: row.name,
      demo: row.mode === "DEMO",
      starts: row.starts.toISOString(),
      ends: row.ends.toISOString(),
      pax: row.pax,
    };
  }
  async read(user: string): Promise<CircleState> {
    const current = await this.membership(this.db, user);
    if (!current) return null;
    const g = current.group;
    const rows = await this.db.select().from(m).where(eq(m.circle, g.id)).orderBy(asc(m.seat));
    const members = await Promise.all(
      rows.map(async (r) => {
        const visit = r.sharedRef ? await this.visit(this.db, r.userId, r.sharedRef) : null;
        const board =
          visit?.demo && r.sharedRef ? await this.queue.read(r.sharedRef, r.userId).catch(() => null) : null;
        const active =
          board?.mine?.state === "WAITING" || board?.mine?.state === "CALLED" ? board.mine : null;
        return {
          ...this.profile(r, g),
          me: r.userId === user,
          id: r.id,
          visit: visit
            ? {
                ...visit,
                queue: active ? (board?.paused ? "PAUSED" : active.state) : null,
                ahead: active?.ahead ?? null,
                deadline: active?.deadline ?? null,
              }
            : null,
        };
      }),
    );
    // Do not return a group that the viewer left during the queue reads.
    if ((await this.membership(this.db, user))?.member.id !== current.member.id) return null;
    return CircleState.parse({
      id: g.id,
      asOf: this.clock.now().toISOString(),
      inviteUntil:
        g.owner === user && g.expires && g.expires > this.clock.now() ? g.expires.toISOString() : null,
      version: g.version,
      plan: g.plan,
      meeting: g.meeting,
      members,
    });
  }
  private async validate(tx: Tx, plan: CirclePlan) {
    if (!plan) return;
    const now = this.clock.now().getTime() + 19800000;
    const day = Date.parse(plan.date);
    if (plan.to && (plan.to < plan.date || Date.parse(plan.to) - day >= 14 * 86400000)) conflict();
    if (day < Math.floor(now / 86400000) * 86400000 || day > now + 365 * 86400000) conflict();
    const rows = await tx
      .select({ slug: temples.slug })
      .from(temples)
      .where(
        and(
          inArray(temples.slug, plan.temples),
          eq(temples.directoryVisible, true),
          eq(temples.status, "ACTIVE"),
        ),
      );
    if (rows.length !== plan.temples.length) conflict();
  }
  async erase(tx: Tx, user: string) {
    const membership = await this.membership(tx, user);
    if (!membership) return;
    const [group] = await tx.select().from(c).where(eq(c.id, membership.group.id)).for("update");
    if (!group) return;
    if (group.owner === user) await tx.delete(c).where(eq(c.id, group.id));
    else await tx.delete(m).where(eq(m.id, membership.member.id));
  }
  async change(p: Principal, a: CircleAction) {
    return this.db.transaction(async (tx) => {
      const user = p.userId;
      const [account] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, user), isNull(users.deletedAt)))
        .for("update");
      if (!account) conflict();
      let invite: { code: string; expires: string } | null = null;
      let id: string;
      if (a.action === "create" || a.action === "join") {
        if (await this.membership(tx, user)) conflict();
        if (a.action === "create") {
          const [created] = await tx.insert(c).values({ owner: user }).returning();
          id = created!.id;
        } else {
          const [g] = await tx
            .select()
            .from(c)
            .where(eq(c.invite, digest(a.code)))
            .for("update");
          if (!g?.expires || g.expires <= this.clock.now()) conflict();
          id = g.id;
          await tx.update(c).set(revoke).where(eq(c.id, id));
        }
        const existing = await tx.select({ seat: m.seat }).from(m).where(eq(m.circle, id));
        const seat = Array.from({ length: 12 }, (_, i) => i + 1).find(
          (n) => !existing.some((x) => x.seat === n),
        );
        if (!seat) conflict();
        const inserted = await tx
          .insert(m)
          .values({
            userId: user,
            circle: id,
            seat,
            alias: a.alias,
            answer: a.action === "create" ? "going" : "maybe",
          })
          .onConflictDoNothing()
          .returning();
        if (!inserted.length) conflict();
      } else {
        id = a.circle;
        const [group] = await tx.select().from(c).where(eq(c.id, id)).for("update");
        const [me] = await tx
          .select()
          .from(m)
          .where(and(eq(m.userId, user), eq(m.circle, id)));
        if (!group || !me) conflict();
        const own = group.owner === user;
        const mine = eq(m.id, me.id),
          here = eq(c.id, id);
        switch (a.action) {
          case "leave":
            await this.erase(tx, user);
            break;
          case "respond":
            if (group.version !== a.version) conflict();
            await tx.update(m).set({ rest: a.rest, answer: a.answer }).where(mine);
            break;
          case "suggest":
            await this.validate(tx, a.plan);
            await tx.update(m).set({ suggestion: a.plan }).where(mine);
            break;
          case "signal":
            await tx
              .update(m)
              .set({ signal: a.signal, at: a.signal === "none" ? null : this.clock.now() })
              .where(mine);
            break;
          case "share":
            if (a.ref && !(await this.visit(tx, user, a.ref))) conflict();
            await tx.update(m).set({ sharedRef: a.ref }).where(mine);
            break;
          default: {
            if (!own) throw new AppException("FORBIDDEN", 403, "Only the organiser can do that.");
            switch (a.action) {
              case "invite": {
                const code = randomUUID(),
                  expires = new Date(this.clock.now().getTime() + 1800000);
                await tx
                  .update(c)
                  .set({ invite: digest(code), expires })
                  .where(here);
                invite = { code, expires: expires.toISOString() };
                break;
              }
              case "revoke":
                await tx.update(c).set(revoke).where(here);
                break;
              case "meeting":
                await tx.update(c).set({ meeting: a.meeting }).where(here);
                break;
              case "plan":
                await this.validate(tx, a.plan);
                await tx.update(c).set({ plan: a.plan, version: randomUUID() }).where(here);
                await tx.update(m).set({ answer: "maybe", signal: "none", at: null }).where(eq(m.circle, id));
                await tx.update(m).set({ answer: "going" }).where(mine);
                break;
              case "transfer":
              case "remove": {
                const [other] = await tx
                  .select()
                  .from(m)
                  .where(and(eq(m.circle, id), eq(m.id, a.member)));
                if (!other || other.id === me.id) conflict();
                if (a.action === "remove") await tx.delete(m).where(eq(m.id, other.id));
                await tx
                  .update(c)
                  .set({ ...revoke, owner: a.action === "transfer" ? other.userId : user })
                  .where(here);
                break;
              }
            }
          }
        }
      }
      await this.audit.record(tx, {
        actor: p,
        action: "user.circle_" + a.action,
        entity: "family_circle",
        entityId: id,
      });
      return { invite };
    });
  }
}
