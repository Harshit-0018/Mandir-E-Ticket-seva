import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  type ExportedWaitlistEntry,
  type JoinWaitlistBody,
  MAX_OPEN_WAITLIST_ENTRIES,
  type WaitlistEntry,
  type WaitlistStatus,
} from "@mds/contracts";
import { and, asc, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { OutboxWriter } from "../../outbox/index.js";
import { PauseService } from "../../operations/index.js";
import { slotInventory, slots } from "../../scheduling/infra/schema.js";
import { addDays, istToday } from "../../scheduling/index.js";
import { checkHold } from "../domain/policy.js";
import { bookingHolds, waitlistEntries } from "../infra/schema.js";
import { BookingService, type SlotRow, slotSummary } from "./booking.service.js";

export const WAITLIST_OFFERED = "waitlist.offered";
/** Offers stop this long before a slot starts: too late to travel for it. */
const OFFER_CUTOFF_MINUTES = 20;
/** Waiting entries kept per slot; more would never be reached. */
const MAX_WAITING_PER_SLOT = 500;

type Actor = Pick<Principal, "userId" | "email" | "name">;
type Row = typeof waitlistEntries.$inferSelect;
const OPEN: WaitlistStatus[] = ["WAITING", "OFFERED"];

/**
 * Waitlist for full slots (ADR-035). Offers are ordinary holds created for the waiting devotee, so the
 * capacity invariant stays in slot_inventory and confirming an offer is the normal booking flow.
 */
@Injectable()
export class WaitlistService {
  private readonly log = new Logger(WaitlistService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(BookingService) private readonly booking: BookingService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
    @Inject(PauseService) private readonly pauses: PauseService,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ---------- devotee ----------

  /** Joins the waitlist of a full slot. Joining again returns the open entry (idempotent). */
  async join(user: Actor, body: JoinWaitlistBody): Promise<WaitlistEntry> {
    const id = await this.db.transaction(async (tx) => {
      const now = this.clock.now();
      const ctx = await this.booking.loadSlot(tx, body.slotId);
      if (!ctx) throw new AppException("NOT_FOUND", 404, "Slot not found", "This slot does not exist.");
      const [open] = await tx
        .select({ id: waitlistEntries.id })
        .from(waitlistEntries)
        .where(
          and(
            eq(waitlistEntries.userId, user.userId),
            eq(waitlistEntries.slotId, body.slotId),
            inArray(waitlistEntries.status, OPEN),
          ),
        );
      if (open) return open.id;

      const violation = checkHold({
        templeStatus: ctx.temple.status,
        bookingMode: ctx.temple.bookingMode,
        typeStatus: ctx.type.status,
        slotStatus: ctx.slot.status,
        startsAt: ctx.slot.startsAt,
        localDate: ctx.slot.localDate,
        maxGroupSize: ctx.type.maxGroupSize,
        lastBookableDate: addDays(istToday(now), ctx.type.bookingWindowDays - 1),
        pax: body.pax,
        now,
      });
      if (violation)
        throw new AppException(violation.code, violation.status, violation.title, violation.detail);
      if (ctx.slot.startsAt.getTime() - now.getTime() <= OFFER_CUTOFF_MINUTES * 60_000) {
        throw new AppException(
          "SLOT_NOT_OPEN",
          409,
          "Too late to wait for this slot",
          "This slot starts too soon for places to be offered. Choose a later time.",
        );
      }
      await this.pauses.assertBookable(tx, ctx.temple.id, ctx.type.id, now);

      // Serialise a person's joins so the open-entry limit is exact.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`waitlist|${user.userId}`}, 0))`);
      const [{ n } = { n: 0 }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(waitlistEntries)
        .where(and(eq(waitlistEntries.userId, user.userId), inArray(waitlistEntries.status, OPEN)));
      if (n >= MAX_OPEN_WAITLIST_ENTRIES) {
        throw new AppException(
          "WAITLIST_LIMIT_REACHED",
          409,
          "Waitlist limit reached",
          `You can wait for at most ${MAX_OPEN_WAITLIST_ENTRIES} slots at a time. Leave one to join another.`,
        );
      }

      // Lock the slot's inventory row: decides "full" against concurrent holds and offers.
      const [inv] = await tx
        .select()
        .from(slotInventory)
        .where(eq(slotInventory.slotId, body.slotId))
        .for("update");
      const free = inv ? inv.capacity - inv.held - inv.booked : 0;
      const [{ waiting } = { waiting: 0 }] = await tx
        .select({ waiting: sql<number>`count(*)::int` })
        .from(waitlistEntries)
        .where(and(eq(waitlistEntries.slotId, body.slotId), eq(waitlistEntries.status, "WAITING")));
      // Places are free and nobody is queued ahead: book directly instead.
      if (free >= body.pax && waiting === 0) {
        throw new AppException(
          "SLOT_HAS_PLACES",
          409,
          "Places are available",
          "This slot has places right now, so you can book it directly.",
        );
      }
      if (waiting >= MAX_WAITING_PER_SLOT) {
        throw new AppException(
          "WAITLIST_LIMIT_REACHED",
          409,
          "Waitlist is full",
          "Too many people are already waiting for this slot. Choose another time.",
        );
      }

      const [row] = await tx
        .insert(waitlistEntries)
        .values({
          templeId: ctx.temple.id,
          darshanTypeId: ctx.type.id,
          slotId: body.slotId,
          userId: user.userId,
          pax: body.pax,
        })
        .returning();
      await this.audit.record(tx, {
        actor: user,
        templeId: ctx.temple.id,
        action: "waitlist.joined",
        entity: "waitlist_entry",
        entityId: row!.id,
        after: { slotId: body.slotId, pax: body.pax },
      });
      return row!.id;
    });
    return this.get(user, id);
  }

  async get(user: Actor, id: string): Promise<WaitlistEntry> {
    const [row] = await this.db
      .select()
      .from(waitlistEntries)
      .where(and(eq(waitlistEntries.id, id), eq(waitlistEntries.userId, user.userId)));
    if (!row) throw new AppException("NOT_FOUND", 404, "Waitlist entry not found");
    const [dto] = await this.toDtos([row]);
    return dto!;
  }

  /** Open entries, plus closed ones for slots that have not started yet. */
  async mine(user: Actor): Promise<WaitlistEntry[]> {
    const now = this.clock.now();
    const rows = await this.db
      .select({ e: waitlistEntries })
      .from(waitlistEntries)
      .innerJoin(slots, eq(slots.id, waitlistEntries.slotId))
      .where(
        and(
          eq(waitlistEntries.userId, user.userId),
          or(inArray(waitlistEntries.status, OPEN), gt(slots.startsAt, now)),
        ),
      )
      .orderBy(desc(waitlistEntries.createdAt))
      .limit(50);
    return this.toDtos(rows.map((r) => r.e));
  }

  /** Leaves the waitlist; an offer's held places are released for the next person. */
  async leave(user: Actor, id: string): Promise<WaitlistEntry> {
    await this.db.transaction(async (tx) => {
      const now = this.clock.now();
      const [row] = await tx
        .select()
        .from(waitlistEntries)
        .where(and(eq(waitlistEntries.id, id), eq(waitlistEntries.userId, user.userId)))
        .for("update");
      if (!row) throw new AppException("NOT_FOUND", 404, "Waitlist entry not found");
      if (!OPEN.includes(row.status as WaitlistStatus)) return;
      await tx
        .update(waitlistEntries)
        .set({ status: "CANCELLED", closedAt: now })
        .where(eq(waitlistEntries.id, id));
      if (row.holdId) await this.releaseHold(tx, row.holdId, now);
      await this.audit.record(tx, {
        actor: user,
        templeId: row.templeId,
        action: "waitlist.left",
        entity: "waitlist_entry",
        entityId: row.id,
        before: { status: row.status },
      });
    });
    return this.get(user, id);
  }

  /** Account deletion: closes the person's open entries and releases offered places. */
  async closeForDeletedUser(tx: Tx, userId: string): Promise<number> {
    const now = this.clock.now();
    const rows = await tx
      .update(waitlistEntries)
      .set({ status: "CANCELLED", closedAt: now })
      .where(and(eq(waitlistEntries.userId, userId), inArray(waitlistEntries.status, OPEN)))
      .returning();
    for (const r of rows) if (r.holdId) await this.releaseHold(tx, r.holdId, now);
    return rows.length;
  }

  async exportForUser(userId: string): Promise<ExportedWaitlistEntry[]> {
    const rows = await this.db
      .select()
      .from(waitlistEntries)
      .where(eq(waitlistEntries.userId, userId))
      .orderBy(asc(waitlistEntries.createdAt));
    const out: ExportedWaitlistEntry[] = [];
    for (const r of rows) {
      const s = slotSummary((await this.booking.loadSlot(this.db, r.slotId))!);
      out.push({
        status: r.status,
        temple: s.temple.name,
        darshanType: s.darshanType.name,
        date: s.localDate,
        start: s.localStart,
        pax: r.pax,
        createdAt: r.createdAt.toISOString(),
        offeredAt: r.offeredAt?.toISOString() ?? null,
        closedAt: r.closedAt?.toISOString() ?? null,
      });
    }
    return out;
  }

  // ---------- worker ----------

  /**
   * One pass: settle offers whose hold ended, expire entries for slots that are too close or closed, then
   * offer free places in joining order. A group that does not fit is skipped (it keeps its place) so a
   * smaller group behind it can use what is free. Safe with several workers (slot rows are locked).
   */
  async processOnce(): Promise<{ offered: number; settled: number; expired: number }> {
    const now = this.clock.now();
    const settled = await this.settleOffers(now);
    const expired = await this.expireUnreachable(now);
    let offered = 0;
    const candidates = await this.db.execute<{ slot_id: string }>(sql`
      select distinct w.slot_id from waitlist_entries w
        join slot_inventory i on i.slot_id = w.slot_id
       where w.status = 'WAITING' and i.capacity - i.held - i.booked > 0
       limit 200`);
    for (const { slot_id } of candidates) {
      try {
        offered += await this.db.transaction((tx) => this.offerForSlot(tx, slot_id, now));
      } catch (err) {
        this.log.error({ err, slotId: slot_id }, "Waitlist offers failed for slot");
      }
    }
    if (offered + settled + expired > 0) {
      this.log.log(`Waitlist: ${offered} offered, ${settled} offers settled, ${expired} expired`);
    }
    return { offered, settled, expired };
  }

  private async offerForSlot(tx: Tx, slotId: string, now: Date): Promise<number> {
    const [inv] = await tx.select().from(slotInventory).where(eq(slotInventory.slotId, slotId)).for("update");
    const ctx = await this.booking.loadSlot(tx, slotId);
    if (!inv || !ctx || !this.offerable(ctx, now)) return 0;
    try {
      await this.pauses.assertBookable(tx, ctx.temple.id, ctx.type.id, now);
    } catch {
      return 0; // paused: offer once the temple resumes bookings
    }
    let free = inv.capacity - inv.held - inv.booked;
    const queue = await tx
      .select()
      .from(waitlistEntries)
      .where(and(eq(waitlistEntries.slotId, slotId), eq(waitlistEntries.status, "WAITING")))
      .orderBy(asc(waitlistEntries.createdAt))
      .for("update", { skipLocked: true });
    const ttlMs = Math.min(
      this.env.WAITLIST_OFFER_SECONDS * 1000,
      ctx.slot.startsAt.getTime() - now.getTime() - 5 * 60_000,
    );
    let offered = 0;
    for (const entry of queue) {
      if (free <= 0) break;
      if (entry.pax > free) continue;
      // A person with another active hold for this darshan type is skipped this round (one hold each).
      const [busy] = await tx
        .select({ id: bookingHolds.id })
        .from(bookingHolds)
        .where(
          and(
            eq(bookingHolds.userId, entry.userId),
            eq(bookingHolds.darshanTypeId, entry.darshanTypeId),
            eq(bookingHolds.status, "ACTIVE"),
            gt(bookingHolds.expiresAt, now),
          ),
        );
      if (busy) continue;
      try {
        await this.booking.assertUnderDailyLimit(tx, entry.userId, entry.templeId, ctx.slot.localDate, false);
      } catch {
        await this.close(tx, entry.id, "EXPIRED", now); // cannot book this day any more
        continue;
      }
      const [hold] = await tx
        .insert(bookingHolds)
        .values({
          templeId: entry.templeId,
          darshanTypeId: entry.darshanTypeId,
          slotId,
          userId: entry.userId,
          pax: entry.pax,
          expiresAt: new Date(now.getTime() + ttlMs),
        })
        .returning();
      await tx
        .update(waitlistEntries)
        .set({ status: "OFFERED", holdId: hold!.id, offeredAt: now })
        .where(eq(waitlistEntries.id, entry.id));
      await this.outbox.enqueue(tx, {
        eventType: WAITLIST_OFFERED,
        aggregateType: "waitlist_entry",
        aggregateId: entry.id,
        templeId: entry.templeId,
        payload: this.offerPayload(entry, hold!.id, hold!.expiresAt, ctx),
      });
      await this.audit.record(tx, {
        actor: null, // the worker, on the waiting person's behalf
        templeId: entry.templeId,
        action: "waitlist.offered",
        entity: "waitlist_entry",
        entityId: entry.id,
        after: { holdId: hold!.id, pax: entry.pax, expiresAt: hold!.expiresAt.toISOString() },
      });
      free -= entry.pax;
      offered++;
    }
    const taken = inv.capacity - inv.held - inv.booked - free;
    if (taken > 0) {
      await tx
        .update(slotInventory)
        .set({ held: sql`${slotInventory.held} + ${taken}`, version: sql`${slotInventory.version} + 1` })
        .where(eq(slotInventory.slotId, slotId));
    }
    return offered;
  }

  /** OFFERED entries whose hold is no longer active: booked if the hold was used, otherwise expired. */
  private async settleOffers(now: Date): Promise<number> {
    const rows = await this.db.execute<{ id: string }>(sql`
      update waitlist_entries w
         set status = case when h.status = 'CONSUMED' then 'BOOKED' else 'EXPIRED' end,
             closed_at = ${now.toISOString()}::timestamptz
        from booking_holds h
       where w.hold_id = h.id and w.status = 'OFFERED'
         and (h.status <> 'ACTIVE' or h.expires_at <= ${now.toISOString()}::timestamptz)
      returning w.id`);
    return rows.length;
  }

  /** WAITING entries for slots that closed, or start too soon for an offer to be useful. */
  private async expireUnreachable(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() + OFFER_CUTOFF_MINUTES * 60_000);
    const rows = await this.db.execute<{ id: string }>(sql`
      update waitlist_entries w set status = 'EXPIRED', closed_at = ${now.toISOString()}::timestamptz
        from slots s
       where w.slot_id = s.id and w.status = 'WAITING'
         and (s.status <> 'OPEN' or s.starts_at <= ${cutoff.toISOString()}::timestamptz)
      returning w.id`);
    return rows.length;
  }

  private offerable(ctx: SlotRow, now: Date): boolean {
    return (
      ctx.slot.status === "OPEN" &&
      ctx.slot.startsAt.getTime() - now.getTime() > OFFER_CUTOFF_MINUTES * 60_000 &&
      ctx.temple.status === "ACTIVE" &&
      ctx.type.status === "ACTIVE"
    );
  }

  private async close(tx: Tx, id: string, status: "EXPIRED", now: Date) {
    await tx.update(waitlistEntries).set({ status, closedAt: now }).where(eq(waitlistEntries.id, id));
  }

  private async releaseHold(tx: Tx, holdId: string, now: Date) {
    const [hold] = await tx
      .update(bookingHolds)
      .set({ status: "RELEASED", closedAt: now })
      .where(and(eq(bookingHolds.id, holdId), eq(bookingHolds.status, "ACTIVE")))
      .returning();
    if (hold) await this.booking.returnHeld(tx, hold.slotId, hold.pax);
  }

  private offerPayload(entry: Row, holdId: string, expiresAt: Date, ctx: SlotRow) {
    const s = slotSummary(ctx);
    return {
      // The address is looked up when the email is sent, so none is stored in the outbox.
      userId: entry.userId,
      slotId: entry.slotId,
      holdId,
      expiresAt: expiresAt.toISOString(),
      templeName: s.temple.name,
      darshanName: s.darshanType.name,
      localDate: s.localDate,
      localStart: s.localStart,
      localEnd: s.localEnd,
      pax: entry.pax,
      demo: ctx.temple.bookingMode === "DEMO",
    };
  }

  private async toDtos(rows: Row[]): Promise<WaitlistEntry[]> {
    const now = this.clock.now();
    const out: WaitlistEntry[] = [];
    for (const r of rows) {
      const ctx = (await this.booking.loadSlot(this.db, r.slotId))!;
      let position: number | null = null;
      if (r.status === "WAITING") {
        const [{ n } = { n: 0 }] = await this.db
          .select({ n: sql<number>`count(*)::int` })
          .from(waitlistEntries)
          .where(
            and(
              eq(waitlistEntries.slotId, r.slotId),
              eq(waitlistEntries.status, "WAITING"),
              sql`${waitlistEntries.createdAt} < ${r.createdAt.toISOString()}::timestamptz`,
            ),
          );
        position = n + 1;
      }
      let offer: WaitlistEntry["offer"] = null;
      let status = r.status as WaitlistStatus;
      if (r.status === "OFFERED" && r.holdId) {
        const [h] = await this.db.select().from(bookingHolds).where(eq(bookingHolds.id, r.holdId));
        const left = h ? Math.floor((h.expiresAt.getTime() - now.getTime()) / 1000) : 0;
        if (h?.status === "ACTIVE" && left > 0) {
          offer = { holdId: h.id, expiresAt: h.expiresAt.toISOString(), expiresInSeconds: left };
        } else {
          status = h?.status === "CONSUMED" ? "BOOKED" : "EXPIRED"; // settled by the next worker pass
        }
      }
      out.push({
        id: r.id,
        status,
        pax: r.pax,
        position,
        offer,
        slot: slotSummary(ctx),
        createdAt: r.createdAt.toISOString(),
      });
    }
    return out;
  }
}
