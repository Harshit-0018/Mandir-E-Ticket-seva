import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  type Attendee,
  type Booking,
  type BookingPass,
  type BookingStatus,
  CHECKIN_EARLY_MINUTES,
  CHECKIN_LATE_MINUTES,
  type ConfirmBookingBody,
  type CreateHoldBody,
  type ExportedBooking,
  fromMinutes,
  type Hold,
  type OfflinePack,
  MAX_BOOKINGS_PER_USER_PER_TEMPLE_DAY,
  type SlotSummary,
  type TempleBookingList,
} from "@mds/contracts";
import { and, asc, desc, eq, gt, inArray, lte, sql } from "drizzle-orm";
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
import { PassTokenService } from "../../passes/index.js";
import { darshanTypes, slotInventory, slots } from "../../scheduling/infra/schema.js";
import { addDays, istToday, utcToIstMinute } from "../../scheduling/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { cancelDeadline, checkHold, generateBookingRef } from "../domain/policy.js";
import { bookingAttendees, bookingHolds, bookings, idempotencyKeys } from "../infra/schema.js";

export const BOOKING_CONFIRMED = "booking.confirmed";
/** What replaces attendee names when an account is deleted. */
export const DELETED_ATTENDEE_NAME = "(removed)";

/** What the gate scanner needs to know about a booking. */
export interface AdmissionView {
  id: string;
  ref: string;
  templeId: string;
  status: BookingStatus;
  pax: number;
  admitted: number;
  darshanTypeName: string;
  localDate: string;
  localStart: string;
  localEnd: string;
  window: { opensAt: Date; closesAt: Date };
  demo: boolean;
  attendees: Attendee[];
}

/** Gates open CHECKIN_EARLY_MINUTES before the slot and close CHECKIN_LATE_MINUTES after it ends. */
export function passWindow(slot: { startsAt: Date; endsAt: Date }) {
  return {
    opensAt: new Date(slot.startsAt.getTime() - CHECKIN_EARLY_MINUTES * 60_000),
    closesAt: new Date(slot.endsAt.getTime() + CHECKIN_LATE_MINUTES * 60_000),
  };
}
export const BOOKING_CANCELLED = "booking.cancelled";
/** A paid booking was cancelled: the payments module refunds it (ADR-047). Payload: { bookingId, reason }. */
export const BOOKING_REFUND_DUE = "booking.refund_due";
/** A reminder before the darshan (R2 push notifications), queued once per booking. */
export const BOOKING_REMINDER = "booking.reminder";
/** Reminders go out up to this long before the slot starts… */
const REMINDER_WINDOW_HOURS = 24;
/** …but not for bookings made this close to the slot (the person has just booked). */
const REMINDER_MIN_LEAD_HOURS = 3;

type Actor = Pick<Principal, "userId" | "email" | "name">;
export type SlotRow = {
  slot: typeof slots.$inferSelect;
  type: typeof darshanTypes.$inferSelect;
  temple: typeof temples.$inferSelect;
};

@Injectable()
export class BookingService {
  private readonly log = new Logger(BookingService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
    @Inject(PassTokenService) private readonly passes: PassTokenService,
    @Inject(PauseService) private readonly pauses: PauseService,
  ) {}

  private async refundDue(tx: Tx, b: typeof bookings.$inferSelect, reason: string) {
    await this.outbox.enqueue(tx, {
      eventType: BOOKING_REFUND_DUE,
      aggregateType: "booking",
      aggregateId: b.id,
      templeId: b.templeId,
      payload: { bookingId: b.id, reason },
    });
  }

  // ---------- payments (ADR-047): used by the payments module ----------

  /** The person's active hold with its price, locked; null if it is not theirs or no longer active. */
  async holdForPayment(tx: Tx, userId: string, holdId: string) {
    const now = this.clock.now();
    const [hold] = await tx
      .select()
      .from(bookingHolds)
      .where(and(eq(bookingHolds.id, holdId), eq(bookingHolds.userId, userId)))
      .for("update");
    if (!hold || hold.status !== "ACTIVE" || hold.expiresAt <= now) return null;
    const ctx = (await this.loadSlot(tx, hold.slotId))!;
    return { hold, ctx, amountPaise: ctx.type.pricePaise * hold.pax };
  }

  /** Keep a hold while the person pays (never shortens it). */
  async extendHold(tx: Tx, holdId: string, until: Date): Promise<Date> {
    const [row] = await tx
      .update(bookingHolds)
      .set({ expiresAt: sql`greatest(${bookingHolds.expiresAt}, ${until.toISOString()}::timestamptz)` })
      .where(and(eq(bookingHolds.id, holdId), eq(bookingHolds.status, "ACTIVE")))
      .returning({ expiresAt: bookingHolds.expiresAt });
    return row?.expiresAt ?? until;
  }

  /** Booking ref by id (for payment results). */
  async refOf(db: Database | Tx, bookingId: string): Promise<string | null> {
    const [r] = await db.select({ ref: bookings.ref }).from(bookings).where(eq(bookings.id, bookingId));
    return r?.ref ?? null;
  }

  // ---------- holds ----------

  /**
   * A real temple takes bookings only while its written permission is active (ADR-046). Expiry is by date, so it
   * is checked on every hold and confirmation, not only when booking is switched on.
   */
  private async assertAuthorised(tx: Tx, templeId: string, bookingMode: string): Promise<void> {
    if (bookingMode !== "NATIVE") return;
    const [r] = await tx.execute<{ ok: boolean }>(
      sql`select mds_temple_booking_authorised(${templeId}) as ok`,
    );
    if (!r?.ok) {
      throw new AppException(
        "TEMPLE_NOT_AUTHORISED",
        409,
        "Online booking is not available",
        "This temple is not taking online bookings here at the moment.",
      );
    }
  }

  /**
   * Reserve `pax` places on a slot for HOLD_TTL_SECONDS. Capacity is taken with one conditional UPDATE
   * on slot_inventory, so concurrent requests can never exceed it (ADR-015). Taking a new hold for the
   * same darshan type releases the user's previous one.
   */
  async createHold(tx: Tx, user: Actor, body: CreateHoldBody): Promise<Hold> {
    const now = this.clock.now();
    const ctx = await this.loadSlot(tx, body.slotId);
    if (!ctx) throw new AppException("NOT_FOUND", 404, "Slot not found", "This slot does not exist.");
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
    await this.pauses.assertBookable(tx, ctx.temple.id, ctx.type.id, now);
    await this.assertAuthorised(tx, ctx.temple.id, ctx.temple.bookingMode);
    // Early feedback only; the limit is enforced exactly (under a lock) when the booking is confirmed.
    await this.assertUnderDailyLimit(tx, user.userId, ctx.temple.id, ctx.slot.localDate, false);

    // Replace the user's previous hold for this darshan type, if any.
    const [previous] = await tx
      .update(bookingHolds)
      .set({ status: "RELEASED", closedAt: now })
      .where(
        and(
          eq(bookingHolds.userId, user.userId),
          eq(bookingHolds.darshanTypeId, ctx.type.id),
          eq(bookingHolds.status, "ACTIVE"),
        ),
      )
      .returning({ slotId: bookingHolds.slotId, pax: bookingHolds.pax });
    if (previous && previous.slotId !== body.slotId) await this.returnHeld(tx, previous.slotId, previous.pax);

    // Lazy expiry: lapsed holds on this slot stop counting now (their places are returned below).
    const expiredPax = await this.expireHoldRows(tx, now, body.slotId);

    const expiresAt = new Date(now.getTime() + this.env.HOLD_TTL_SECONDS * 1000);
    const [hold] = await tx
      .insert(bookingHolds)
      .values({
        templeId: ctx.temple.id,
        darshanTypeId: ctx.type.id,
        slotId: body.slotId,
        userId: user.userId,
        pax: body.pax,
        expiresAt,
      })
      .returning();

    // Capacity is decided by ONE conditional update of the slot's inventory row, the last write of the
    // transaction, so the row lock that serialises concurrent holds is held as briefly as possible.
    const freed = expiredPax + (previous?.slotId === body.slotId ? previous.pax : 0);
    const delta = body.pax - freed;
    const [taken] = await tx
      .update(slotInventory)
      .set({ held: sql`${slotInventory.held} + ${delta}`, version: sql`${slotInventory.version} + 1` })
      .where(
        and(
          eq(slotInventory.slotId, body.slotId),
          sql`${slotInventory.held} + ${slotInventory.booked} + ${delta} <= ${slotInventory.capacity}`,
        ),
      )
      .returning({ slotId: slotInventory.slotId });
    if (!taken) {
      throw new AppException(
        "SLOT_FULL",
        409,
        "Slot is full",
        `There are not enough places left in this slot for ${body.pax} ${body.pax === 1 ? "person" : "people"}. Choose another time.`,
      ); // rolls back the hold row and the releases above
    }
    return holdDto(hold!, ctx, now);
  }

  async getHold(user: Actor, holdId: string): Promise<Hold> {
    const [hold] = await this.db
      .select()
      .from(bookingHolds)
      .where(and(eq(bookingHolds.id, holdId), eq(bookingHolds.userId, user.userId)));
    if (!hold) throw new AppException("NOT_FOUND", 404, "Hold not found");
    const ctx = await this.loadSlot(this.db, hold.slotId);
    const now = this.clock.now();
    const lapsed = hold.status === "ACTIVE" && hold.expiresAt <= now;
    return holdDto(lapsed ? { ...hold, status: "EXPIRED" } : hold, ctx!, now);
  }

  /** Give places back. Releasing a hold that is no longer active is a no-op. */
  async releaseHold(user: Actor, holdId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [hold] = await tx
        .update(bookingHolds)
        .set({ status: "RELEASED", closedAt: this.clock.now() })
        .where(
          and(
            eq(bookingHolds.id, holdId),
            eq(bookingHolds.userId, user.userId),
            eq(bookingHolds.status, "ACTIVE"),
          ),
        )
        .returning();
      if (hold) {
        await this.returnHeld(tx, hold.slotId, hold.pax);
        return;
      }
      const [exists] = await tx
        .select({ id: bookingHolds.id })
        .from(bookingHolds)
        .where(and(eq(bookingHolds.id, holdId), eq(bookingHolds.userId, user.userId)));
      if (!exists) throw new AppException("NOT_FOUND", 404, "Hold not found");
    });
  }

  // ---------- bookings ----------

  /**
   * Turn a hold into a booking. A paid hold (price > 0) can only be confirmed by the payments module after the
   * payment is verified, passing `paid` (ADR-047); POST /bookings for it answers PAYMENT_REQUIRED.
   */
  async confirm(
    tx: Tx,
    user: Actor,
    body: ConfirmBookingBody,
    paid?: { amountPaise: number },
  ): Promise<Booking> {
    const now = this.clock.now();
    const [hold] = await tx
      .select()
      .from(bookingHolds)
      .where(and(eq(bookingHolds.id, body.holdId), eq(bookingHolds.userId, user.userId)))
      .for("update");
    if (!hold) throw new AppException("NOT_FOUND", 404, "Hold not found");
    if (hold.status === "CONSUMED") {
      throw new AppException(
        "CONFLICT",
        409,
        "Already booked",
        "This hold has already been turned into a booking.",
      );
    }
    if (hold.status !== "ACTIVE" || hold.expiresAt <= now) {
      throw new AppException(
        "HOLD_EXPIRED",
        410,
        "Your hold has expired",
        "The places were released because the booking was not completed in time. Please choose the slot again.",
      );
    }
    await this.pauses.assertBookable(tx, hold.templeId, hold.darshanTypeId, now);
    const [mode] = await tx
      .select({ bookingMode: temples.bookingMode })
      .from(temples)
      .where(eq(temples.id, hold.templeId));
    await this.assertAuthorised(tx, hold.templeId, mode?.bookingMode ?? "");
    if (body.attendees.length !== hold.pax) {
      throw new AppException(
        "VALIDATION_FAILED",
        400,
        "Attendee details missing",
        `Enter details for exactly ${hold.pax} ${hold.pax === 1 ? "person" : "people"}.`,
        [{ path: "attendees", message: `Expected ${hold.pax} attendees` }],
      );
    }
    const ctx = (await this.loadSlot(tx, hold.slotId))!;
    if (ctx.slot.status !== "OPEN" || ctx.slot.startsAt <= now) {
      throw new AppException(
        "SLOT_NOT_OPEN",
        409,
        "Slot is not open",
        "This slot has started or was closed by the temple.",
      );
    }
    const due = ctx.type.pricePaise * hold.pax;
    if (due > 0 && !paid) {
      throw new AppException(
        "PAYMENT_REQUIRED",
        402,
        "Payment needed",
        "This darshan has a fee. Pay first; the booking is confirmed as soon as the payment is verified.",
      );
    }
    if (paid && paid.amountPaise !== due) {
      throw new AppException(
        "CONFLICT",
        409,
        "Price changed",
        "The temple changed the price after you started paying. Your payment will be refunded.",
      );
    }
    await this.assertUnderDailyLimit(tx, user.userId, ctx.temple.id, ctx.slot.localDate);

    await tx
      .update(slotInventory)
      .set({
        held: sql`${slotInventory.held} - ${hold.pax}`,
        booked: sql`${slotInventory.booked} + ${hold.pax}`,
        version: sql`${slotInventory.version} + 1`,
      })
      .where(eq(slotInventory.slotId, hold.slotId));
    await tx
      .update(bookingHolds)
      .set({ status: "CONSUMED", closedAt: now })
      .where(eq(bookingHolds.id, hold.id));

    let row: typeof bookings.$inferSelect | undefined;
    for (let attempt = 0; !row && attempt < 5; attempt++) {
      [row] = await tx
        .insert(bookings)
        .values({
          ref: generateBookingRef(),
          templeId: ctx.temple.id,
          darshanTypeId: ctx.type.id,
          slotId: hold.slotId,
          userId: user.userId,
          holdId: hold.id,
          pax: hold.pax,
          localDate: ctx.slot.localDate,
          amountPaise: paid ? paid.amountPaise : 0,
        })
        .onConflictDoNothing({ target: bookings.ref })
        .returning();
    }
    if (!row) throw new Error("Could not allocate a unique booking reference");
    await tx.insert(bookingAttendees).values(
      body.attendees.map((a, i) => ({
        bookingId: row!.id,
        position: i,
        displayName: a.displayName,
        ageBand: a.ageBand,
      })),
    );

    await this.audit.record(tx, {
      actor: user,
      templeId: ctx.temple.id,
      action: "booking.confirmed",
      entity: "booking",
      entityId: row.id,
      after: { ref: row.ref, slotId: hold.slotId, pax: hold.pax }, // no attendee names in the audit log
    });
    await this.outbox.enqueue(tx, {
      eventType: BOOKING_CONFIRMED,
      aggregateType: "booking",
      aggregateId: row.id,
      templeId: ctx.temple.id,
      payload: { ...this.emailPayload(row, ctx, user) },
      redactAfterDispatch: ["email"],
    });
    return bookingDto(row, body.attendees, ctx, now);
  }

  async cancel(tx: Tx, user: Actor, ref: string, reason: string | undefined): Promise<Booking> {
    const now = this.clock.now();
    const [row] = await tx
      .select()
      .from(bookings)
      .where(and(eq(bookings.ref, ref), eq(bookings.userId, user.userId)))
      .for("update");
    if (!row) throw new AppException("NOT_FOUND", 404, "Booking not found");
    if (row.status !== "CONFIRMED") {
      throw new AppException(
        "CONFLICT",
        409,
        "Already cancelled",
        "This booking has already been cancelled.",
      );
    }
    if (row.admitted > 0) {
      throw new AppException(
        "CONFLICT",
        409,
        "Already used",
        "Someone has already entered with this booking.",
      );
    }
    const ctx = (await this.loadSlot(tx, row.slotId))!;
    if (now >= cancelDeadline(ctx.slot.startsAt, ctx.type.cancellationCutoffMinutes)) {
      throw new AppException(
        "CANCELLATION_CUTOFF_PASSED",
        409,
        "Too late to cancel",
        `Bookings for this darshan can be cancelled up to ${ctx.type.cancellationCutoffMinutes} minutes before the slot starts.`,
      );
    }
    await tx
      .update(slotInventory)
      .set({ booked: sql`${slotInventory.booked} - ${row.pax}`, version: sql`${slotInventory.version} + 1` })
      .where(eq(slotInventory.slotId, row.slotId));
    const [updated] = await tx
      .update(bookings)
      .set({ status: "CANCELLED_BY_USER", cancelledAt: now, cancelReason: reason ?? null })
      .where(eq(bookings.id, row.id))
      .returning();
    await this.audit.record(tx, {
      actor: user,
      templeId: ctx.temple.id,
      action: "booking.cancelled_by_user",
      entity: "booking",
      entityId: row.id,
      before: { status: "CONFIRMED" },
      after: { status: "CANCELLED_BY_USER", ref: row.ref, pax: row.pax },
    });
    await this.outbox.enqueue(tx, {
      eventType: BOOKING_CANCELLED,
      aggregateType: "booking",
      aggregateId: row.id,
      templeId: ctx.temple.id,
      payload: { ...this.emailPayload(updated!, ctx, user) },
      redactAfterDispatch: ["email"],
    });
    if (row.amountPaise > 0) await this.refundDue(tx, row, "CANCELLED_BY_USER");
    return bookingDto(updated!, await this.attendeesOf(tx, row.id), ctx, now);
  }

  /** The entry pass of one of my confirmed bookings, until its gate window closes. */
  async getPass(user: Actor, ref: string): Promise<BookingPass> {
    const [row] = await this.db
      .select()
      .from(bookings)
      .where(and(eq(bookings.ref, ref.toUpperCase()), eq(bookings.userId, user.userId)));
    if (!row) throw new AppException("NOT_FOUND", 404, "Booking not found");
    if (row.status !== "CONFIRMED") {
      throw new AppException("CONFLICT", 409, "No pass", "Only confirmed bookings have an entry pass.");
    }
    const ctx = (await this.loadSlot(this.db, row.slotId))!;
    const window = passWindow(ctx.slot);
    if (this.clock.now() > window.closesAt) {
      throw new AppException(
        "CONFLICT",
        409,
        "Pass expired",
        "The entry window for this booking has closed.",
      );
    }
    return {
      ref: row.ref,
      token: this.passes.sign({
        bid: row.ref,
        pax: row.pax,
        iat: row.createdAt.toISOString(),
        exp: window.closesAt.toISOString(),
      }),
      validFrom: window.opensAt.toISOString(),
      validUntil: window.closesAt.toISOString(),
      demo: ctx.temple.bookingMode === "DEMO",
    };
  }

  // ---------- admission (used by the ticketing module) ----------

  /** A temple's booking by reference, locked for update when admitting. */
  /**
   * Whether a booking with this reference exists at any temple. Says nothing else about it. Runs past
   * row-level security on purpose (SQL function `mds_booking_ref_exists`, ADR-043): the gate must be able
   * to answer "this pass is for another temple".
   */
  async refExistsAnywhere(tx: Tx, ref: string): Promise<boolean> {
    const rows = await tx.execute<{ ok: boolean }>(
      sql`select mds_booking_ref_exists(${ref.toUpperCase()}) as ok`,
    );
    return Boolean(rows[0]?.ok);
  }

  async findForAdmission(
    tx: Tx,
    templeId: string | null,
    ref: string,
    lock: boolean,
  ): Promise<AdmissionView | null> {
    const q = tx
      .select({ b: bookings, slot: slots, type: darshanTypes, temple: temples })
      .from(bookings)
      .innerJoin(slots, eq(slots.id, bookings.slotId))
      .innerJoin(darshanTypes, eq(darshanTypes.id, bookings.darshanTypeId))
      .innerJoin(temples, eq(temples.id, bookings.templeId))
      .where(
        and(eq(bookings.ref, ref.toUpperCase()), templeId ? eq(bookings.templeId, templeId) : undefined),
      );
    const [row] = lock ? await q.for("update", { of: bookings }) : await q;
    if (!row) return null;
    return {
      id: row.b.id,
      ref: row.b.ref,
      templeId: row.b.templeId,
      status: row.b.status as BookingStatus,
      pax: row.b.pax,
      admitted: row.b.admitted,
      darshanTypeName: row.type.nameEn,
      localDate: row.slot.localDate,
      localStart: fromMinutes(utcToIstMinute(row.slot.localDate, row.slot.startsAt)),
      localEnd: fromMinutes(utcToIstMinute(row.slot.localDate, row.slot.endsAt)),
      window: passWindow(row.slot),
      demo: row.temple.bookingMode === "DEMO",
      attendees: await this.attendeesOf(tx, row.b.id),
    };
  }

  /** A temple's bookings on one IST date for an offline scanner pack (ADR-037): no names, no user ids. */
  async offlineRoster(templeId: string, localDate: string): Promise<OfflinePack["bookings"]> {
    const rows = await this.db
      .select({ b: bookings, slot: slots, type: darshanTypes, temple: temples })
      .from(bookings)
      .innerJoin(slots, eq(slots.id, bookings.slotId))
      .innerJoin(darshanTypes, eq(darshanTypes.id, bookings.darshanTypeId))
      .innerJoin(temples, eq(temples.id, bookings.templeId))
      .where(and(eq(bookings.templeId, templeId), eq(bookings.localDate, localDate)))
      .orderBy(asc(slots.startsAt), asc(bookings.ref));
    return rows.map((r) => {
      const w = passWindow(r.slot);
      return {
        ref: r.b.ref,
        status: r.b.status,
        pax: r.b.pax,
        admitted: r.b.admitted,
        darshanTypeName: r.type.nameEn,
        localStart: fromMinutes(utcToIstMinute(r.slot.localDate, r.slot.startsAt)),
        localEnd: fromMinutes(utcToIstMinute(r.slot.localDate, r.slot.endsAt)),
        opensAt: w.opensAt.toISOString(),
        closesAt: w.closesAt.toISOString(),
        demo: r.temple.bookingMode === "DEMO",
      };
    });
  }

  /** Adds `count` admissions; the database guarantees admitted ≤ pax and never decreases. */
  async recordAdmission(tx: Tx, bookingId: string, count: number): Promise<number> {
    const [row] = await tx
      .update(bookings)
      .set({ admitted: sql`${bookings.admitted} + ${count}` })
      .where(
        and(
          eq(bookings.id, bookingId),
          eq(bookings.status, "CONFIRMED"),
          sql`${bookings.admitted} + ${count} <= ${bookings.pax}`,
        ),
      )
      .returning({ admitted: bookings.admitted });
    if (!row) throw new AppException("TICKET_ALREADY_USED", 409, "Not enough places left on this pass");
    return row.admitted;
  }

  /**
   * Marks confirmed bookings with nobody admitted as NO_SHOW once their gate window has closed. Places are
   * not returned: the slot is over. Runs in the worker.
   */
  async markNoShows(batch = 500): Promise<number> {
    const now = this.clock.now();
    const cutoff = new Date(now.getTime() - CHECKIN_LATE_MINUTES * 60_000);
    const rows = await this.db.execute<{ id: string; temple_id: string; ref: string }>(sql`
      update bookings b set status = 'NO_SHOW'
        from slots s
       where s.id = b.slot_id and b.status = 'CONFIRMED' and b.admitted = 0
         and s.ends_at <= ${cutoff.toISOString()}::timestamptz
         and b.id in (select b2.id from bookings b2 join slots s2 on s2.id = b2.slot_id
                       where b2.status = 'CONFIRMED' and b2.admitted = 0
                         and s2.ends_at <= ${cutoff.toISOString()}::timestamptz
                       limit ${batch} for update of b2 skip locked)
      returning b.id, b.temple_id, b.ref`);
    if (rows.length > 0) this.log.log(`Marked ${rows.length} booking(s) as no-show`);
    return rows.length;
  }

  /**
   * Queues a reminder for confirmed bookings whose slot starts within the next day. Each booking is reminded at
   * most once (reminder_queued_at, set in the same transaction as the outbox event). Returns reminders queued.
   */
  async queueReminders(batch = 200): Promise<number> {
    const now = this.clock.now();
    const soonest = new Date(now.getTime() + 30 * 60_000).toISOString();
    const latest = new Date(now.getTime() + REMINDER_WINDOW_HOURS * 3_600_000).toISOString();
    return this.db.transaction(async (tx) => {
      const rows = await tx.execute<{
        id: string;
        ref: string;
        user_id: string;
        slot_id: string;
        temple_id: string;
      }>(sql`
        update bookings b set reminder_queued_at = ${now.toISOString()}::timestamptz
         where b.id in (
           select b2.id from bookings b2 join slots s on s.id = b2.slot_id
            where b2.status = 'CONFIRMED' and b2.reminder_queued_at is null
              and s.starts_at > ${soonest}::timestamptz and s.starts_at <= ${latest}::timestamptz
              and b2.created_at <= s.starts_at - make_interval(hours => ${REMINDER_MIN_LEAD_HOURS})
            limit ${batch} for update of b2 skip locked)
        returning b.id, b.ref, b.user_id, b.slot_id, b.temple_id`);
      for (const r of rows) {
        const ctx = await this.loadSlot(tx, r.slot_id);
        if (!ctx) continue;
        const s = slotSummary(ctx);
        await this.outbox.enqueue(tx, {
          eventType: BOOKING_REMINDER,
          aggregateType: "booking",
          aggregateId: r.id,
          templeId: r.temple_id,
          payload: {
            userId: r.user_id,
            ref: r.ref,
            templeName: s.temple.name,
            darshanName: s.darshanType.name,
            localDate: s.localDate,
            localStart: s.localStart,
            demo: ctx.temple.bookingMode === "DEMO",
          },
        });
      }
      return rows.length;
    });
  }

  async getBooking(user: Actor, ref: string): Promise<Booking> {
    const [row] = await this.db
      .select()
      .from(bookings)
      .where(and(eq(bookings.ref, ref.toUpperCase()), eq(bookings.userId, user.userId)));
    if (!row) throw new AppException("NOT_FOUND", 404, "Booking not found");
    const ctx = (await this.loadSlot(this.db, row.slotId))!;
    return bookingDto(row, await this.attendeesOf(this.db, row.id), ctx, this.clock.now());
  }

  async myBookings(user: Actor, when: "upcoming" | "past"): Promise<Booking[]> {
    const now = this.clock.now();
    const rows = await this.db
      .select({ b: bookings, slot: slots, type: darshanTypes, temple: temples })
      .from(bookings)
      .innerJoin(slots, eq(slots.id, bookings.slotId))
      .innerJoin(darshanTypes, eq(darshanTypes.id, bookings.darshanTypeId))
      .innerJoin(temples, eq(temples.id, bookings.templeId))
      .where(
        and(
          eq(bookings.userId, user.userId),
          when === "upcoming" ? gt(slots.endsAt, now) : lte(slots.endsAt, now),
        ),
      )
      .orderBy(when === "upcoming" ? asc(slots.startsAt) : desc(slots.startsAt))
      .limit(100);
    const attendees = await this.attendeesFor(rows.map((r) => r.b.id));
    return rows.map((r) => bookingDto(r.b, attendees.get(r.b.id) ?? [], r, now));
  }

  /** All of a person's bookings for their personal data export (DPDP right to access). */
  async exportForUser(userId: string): Promise<ExportedBooking[]> {
    const rows = await this.db
      .select({ b: bookings, slot: slots, type: darshanTypes, temple: temples })
      .from(bookings)
      .innerJoin(slots, eq(slots.id, bookings.slotId))
      .innerJoin(darshanTypes, eq(darshanTypes.id, bookings.darshanTypeId))
      .innerJoin(temples, eq(temples.id, bookings.templeId))
      .where(eq(bookings.userId, userId))
      .orderBy(desc(slots.startsAt));
    const attendees = await this.attendeesFor(rows.map((r) => r.b.id));
    return rows.map((r) => {
      return {
        ref: r.b.ref,
        status: r.b.status,
        temple: r.temple.name,
        darshanType: r.type.nameEn,
        date: r.b.localDate,
        start: fromMinutes(utcToIstMinute(r.slot.localDate, r.slot.startsAt)),
        end: fromMinutes(utcToIstMinute(r.slot.localDate, r.slot.endsAt)),
        pax: r.b.pax,
        admitted: r.b.admitted,
        attendees: (attendees.get(r.b.id) ?? []).map((a) => ({ name: a.displayName, ageBand: a.ageBand })),
        createdAt: r.b.createdAt.toISOString(),
        cancelledAt: r.b.cancelledAt?.toISOString() ?? null,
      };
    });
  }

  /**
   * Account deletion (ADR-033), inside the caller's transaction: releases active holds, cancels bookings
   * whose slot has not started and nobody has entered (ignoring the usual cut-off, so places return),
   * removes attendee names from every booking and drops stored idempotent responses. Booking rows stay
   * for temple counts, without names. No emails are sent: the address is about to be erased.
   */
  async closeForDeletedUser(tx: Tx, actor: Actor): Promise<{ cancelled: number; holdsReleased: number }> {
    const now = this.clock.now();
    const holds = await tx
      .update(bookingHolds)
      .set({ status: "RELEASED", closedAt: now })
      .where(and(eq(bookingHolds.userId, actor.userId), eq(bookingHolds.status, "ACTIVE")))
      .returning({ slotId: bookingHolds.slotId, pax: bookingHolds.pax });
    for (const h of holds) await this.returnHeld(tx, h.slotId, h.pax);

    const open = await tx
      .select({ b: bookings })
      .from(bookings)
      .innerJoin(slots, eq(slots.id, bookings.slotId))
      .where(
        and(
          eq(bookings.userId, actor.userId),
          eq(bookings.status, "CONFIRMED"),
          eq(bookings.admitted, 0),
          gt(slots.startsAt, now),
        ),
      )
      .for("update", { of: bookings });
    for (const { b } of open) {
      await tx
        .update(slotInventory)
        .set({ booked: sql`${slotInventory.booked} - ${b.pax}`, version: sql`${slotInventory.version} + 1` })
        .where(eq(slotInventory.slotId, b.slotId));
      await tx
        .update(bookings)
        .set({ status: "CANCELLED_BY_USER", cancelledAt: now, cancelReason: "ACCOUNT_DELETED" })
        .where(eq(bookings.id, b.id));
      await this.audit.record(tx, {
        actor,
        templeId: b.templeId,
        action: "booking.cancelled_by_user",
        entity: "booking",
        entityId: b.id,
        before: { status: "CONFIRMED" },
        after: { status: "CANCELLED_BY_USER", ref: b.ref, pax: b.pax, reason: "ACCOUNT_DELETED" },
      });
      if (b.amountPaise > 0) await this.refundDue(tx, b, "ACCOUNT_DELETED");
    }

    await tx.execute(sql`
      update booking_attendees a set display_name = ${DELETED_ATTENDEE_NAME}
        from bookings b where b.id = a.booking_id and b.user_id = ${actor.userId}`);
    await tx.delete(idempotencyKeys).where(eq(idempotencyKeys.userId, actor.userId));
    return { cancelled: open.length, holdsReleased: holds.length };
  }

  async templeBookings(
    templeId: string,
    q: { date: string; darshanTypeId?: string; ref?: string },
  ): Promise<TempleBookingList> {
    const rows = await this.db
      .select({
        b: {
          id: bookings.id,
          ref: bookings.ref,
          status: bookings.status,
          pax: bookings.pax,
          admitted: bookings.admitted,
          amountPaise: bookings.amountPaise,
          createdAt: bookings.createdAt,
        },
        slot: { id: slots.id, localDate: slots.localDate, startsAt: slots.startsAt, endsAt: slots.endsAt },
        typeName: darshanTypes.nameEn,
      })
      .from(bookings)
      .innerJoin(slots, eq(slots.id, bookings.slotId))
      .innerJoin(darshanTypes, eq(darshanTypes.id, bookings.darshanTypeId))
      .where(
        and(
          eq(bookings.templeId, templeId),
          eq(bookings.localDate, q.date),
          q.darshanTypeId ? eq(bookings.darshanTypeId, q.darshanTypeId) : undefined,
          q.ref ? eq(bookings.ref, q.ref) : undefined,
        ),
      )
      .orderBy(asc(slots.startsAt), asc(bookings.createdAt))
      .limit(1000);
    const attendees = await this.attendeesFor(rows.map((r) => r.b.id));
    const confirmed = rows.filter((r) => r.b.status === "CONFIRMED");
    return {
      date: q.date,
      totals: {
        bookings: confirmed.length,
        confirmedPax: confirmed.reduce((n, r) => n + r.b.pax, 0),
        admitted: rows.reduce((n, r) => n + r.b.admitted, 0),
      },
      items: rows.map((r) => ({
        ref: r.b.ref,
        status: r.b.status as BookingStatus,
        pax: r.b.pax,
        admitted: r.b.admitted,
        attendees: attendees.get(r.b.id) ?? [],
        darshanTypeName: r.typeName,
        amountPaise: r.b.amountPaise,
        localStart: fromMinutes(utcToIstMinute(r.slot.localDate, r.slot.startsAt)),
        localEnd: fromMinutes(utcToIstMinute(r.slot.localDate, r.slot.endsAt)),
        slotId: r.slot.id,
        createdAt: r.b.createdAt.toISOString(),
      })),
    };
  }

  /** Day totals for the operations dashboard (counts only, no personal data). */
  /** Accounts with a confirmed booking at the temple on a day (IST), for crowd alerts (R3). */
  async bookersOn(templeId: string, localDate: string): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ userId: bookings.userId })
      .from(bookings)
      .where(
        and(
          eq(bookings.templeId, templeId),
          eq(bookings.localDate, localDate),
          eq(bookings.status, "CONFIRMED"),
        ),
      );
    return rows.map((r) => r.userId).filter((u): u is string => !!u);
  }

  async dayStats(
    templeId: string,
    date: string,
  ): Promise<{ confirmed: number; people: number; admitted: number; noShow: number; cancelled: number }> {
    const [r] = await this.db
      .select({
        confirmed: sql<number>`count(*) filter (where ${bookings.status} = 'CONFIRMED')::int`,
        people: sql<number>`coalesce(sum(${bookings.pax}) filter (where ${bookings.status} in ('CONFIRMED','NO_SHOW')), 0)::int`,
        admitted: sql<number>`coalesce(sum(${bookings.admitted}), 0)::int`,
        noShow: sql<number>`count(*) filter (where ${bookings.status} = 'NO_SHOW')::int`,
        cancelled: sql<number>`count(*) filter (where ${bookings.status} like 'CANCELLED%')::int`,
      })
      .from(bookings)
      .where(and(eq(bookings.templeId, templeId), eq(bookings.localDate, date)));
    return r ?? { confirmed: 0, people: 0, admitted: 0, noShow: 0, cancelled: 0 };
  }

  /** People booked (confirmed or no-show) and admitted per slot on one IST date. */
  async slotDayStats(
    templeId: string,
    date: string,
  ): Promise<Map<string, { people: number; admitted: number }>> {
    const rows = await this.db
      .select({
        slotId: bookings.slotId,
        people: sql<number>`coalesce(sum(${bookings.pax}) filter (where ${bookings.status} in ('CONFIRMED','NO_SHOW')), 0)::int`,
        admitted: sql<number>`coalesce(sum(${bookings.admitted}), 0)::int`,
      })
      .from(bookings)
      .where(and(eq(bookings.templeId, templeId), eq(bookings.localDate, date)))
      .groupBy(bookings.slotId);
    return new Map(rows.map((r) => [r.slotId, { people: r.people, admitted: r.admitted }]));
  }

  // ---------- expiry ----------

  /** Releases lapsed holds in batches (worker). Safe with several workers. */
  async sweepExpiredHolds(batch = 500): Promise<number> {
    const now = this.clock.now();
    let total = 0;
    for (;;) {
      const n = await this.db.transaction((tx) => this.expireHolds(tx, now, undefined, batch));
      total += n;
      if (n < batch) break;
    }
    if (total > 0) this.log.log(`Released ${total} expired hold(s)`);
    return total;
  }

  /** Marks lapsed ACTIVE holds on one slot EXPIRED without touching inventory; returns their total pax. */
  private async expireHoldRows(tx: Tx, now: Date, slotId: string): Promise<number> {
    const rows = await tx.execute<{ pax: number }>(sql`
      update booking_holds set status = 'EXPIRED', closed_at = ${now.toISOString()}::timestamptz
       where slot_id = ${slotId} and status = 'ACTIVE' and expires_at <= ${now.toISOString()}::timestamptz
      returning pax`);
    return rows.reduce((n, r) => n + Number(r.pax), 0);
  }

  /** Marks lapsed ACTIVE holds EXPIRED and returns their places, optionally for one slot only. */
  private async expireHolds(tx: Tx, now: Date, slotId?: string, limit = 500): Promise<number> {
    const expired = await tx.execute<{ slot_id: string; pax: number }>(sql`
      with lapsed as (
        select id from booking_holds
         where status = 'ACTIVE' and expires_at <= ${now.toISOString()}::timestamptz
           ${slotId ? sql`and slot_id = ${slotId}` : sql``}
         order by expires_at
         limit ${limit}
         for update skip locked)
      update booking_holds h set status = 'EXPIRED', closed_at = ${now.toISOString()}::timestamptz
        from lapsed where h.id = lapsed.id
      returning h.slot_id, h.pax`);
    const perSlot = new Map<string, number>();
    for (const r of expired) perSlot.set(r.slot_id, (perSlot.get(r.slot_id) ?? 0) + Number(r.pax));
    for (const [slot, pax] of perSlot) await this.returnHeld(tx, slot, pax);
    return expired.length;
  }

  // ---------- helpers ----------

  async returnHeld(tx: Tx, slotId: string, pax: number) {
    await tx
      .update(slotInventory)
      .set({ held: sql`${slotInventory.held} - ${pax}`, version: sql`${slotInventory.version} + 1` })
      .where(eq(slotInventory.slotId, slotId));
  }

  /**
   * At most MAX_BOOKINGS_PER_USER_PER_TEMPLE_DAY confirmed bookings per user, temple and date. An advisory
   * lock serialises a user's concurrent requests for the same temple and date so the count stays exact.
   */
  async assertUnderDailyLimit(tx: Tx, userId: string, templeId: string, localDate: string, exact = true) {
    if (exact) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`limit|${userId}|${templeId}|${localDate}`}, 0))`,
      );
    }
    const [{ n } = { n: 0 }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(bookings)
      .where(
        and(
          eq(bookings.userId, userId),
          eq(bookings.templeId, templeId),
          eq(bookings.localDate, localDate),
          eq(bookings.status, "CONFIRMED"),
        ),
      );
    if (n >= MAX_BOOKINGS_PER_USER_PER_TEMPLE_DAY) {
      throw new AppException(
        "BOOKING_LIMIT_REACHED",
        409,
        "Booking limit reached",
        `You can have at most ${MAX_BOOKINGS_PER_USER_PER_TEMPLE_DAY} bookings at this temple on one day.`,
      );
    }
  }

  async loadSlot(db: Database | Tx, slotId: string): Promise<SlotRow | undefined> {
    const [row] = await db
      .select({ slot: slots, type: darshanTypes, temple: temples })
      .from(slots)
      .innerJoin(darshanTypes, eq(darshanTypes.id, slots.darshanTypeId))
      .innerJoin(temples, eq(temples.id, slots.templeId))
      .where(eq(slots.id, slotId));
    return row;
  }

  private async attendeesOf(db: Database | Tx, bookingId: string): Promise<Attendee[]> {
    return (await this.attendeesFor([bookingId], db)).get(bookingId) ?? [];
  }

  private async attendeesFor(ids: string[], db: Database | Tx = this.db): Promise<Map<string, Attendee[]>> {
    const map = new Map<string, Attendee[]>();
    if (ids.length === 0) return map;
    const rows = await db
      .select({
        bookingId: bookingAttendees.bookingId,
        displayName: bookingAttendees.displayName,
        ageBand: bookingAttendees.ageBand,
      })
      .from(bookingAttendees)
      .where(inArray(bookingAttendees.bookingId, ids))
      .orderBy(asc(bookingAttendees.position));
    for (const r of rows) {
      const list = map.get(r.bookingId) ?? [];
      list.push({ displayName: r.displayName, ageBand: r.ageBand as Attendee["ageBand"] });
      map.set(r.bookingId, list);
    }
    return map;
  }

  private emailPayload(row: typeof bookings.$inferSelect, ctx: SlotRow, user: Actor) {
    const s = slotSummary(ctx);
    return {
      ref: row.ref,
      // For push notifications (R2): sent to the account's phones.
      userId: row.userId,
      email: user.email,
      name: user.name || null,
      templeName: s.temple.name,
      darshanName: s.darshanType.name,
      localDate: s.localDate,
      localStart: s.localStart,
      localEnd: s.localEnd,
      pax: row.pax,
      demo: ctx.temple.bookingMode === "DEMO",
      // For the pass QR in the confirmation email (identical to the pass page: signing is deterministic).
      iat: row.createdAt.toISOString(),
      exp: passWindow(ctx.slot).closesAt.toISOString(),
    };
  }
}

// ---------- mapping ----------

export function slotSummary(ctx: SlotRow): SlotSummary {
  const { slot, type, temple } = ctx;
  return {
    slotId: slot.id,
    startsAt: slot.startsAt.toISOString(),
    endsAt: slot.endsAt.toISOString(),
    localDate: slot.localDate,
    localStart: fromMinutes(utcToIstMinute(slot.localDate, slot.startsAt)),
    localEnd: fromMinutes(utcToIstMinute(slot.localDate, slot.endsAt)),
    temple: {
      id: temple.id,
      slug: temple.slug,
      name: temple.name,
      bookingMode: temple.bookingMode as "NATIVE" | "DEMO",
    },
    darshanType: {
      id: type.id,
      name: type.nameEn,
      maxGroupSize: type.maxGroupSize,
      pricePaise: type.pricePaise,
    },
  };
}

function holdDto(h: typeof bookingHolds.$inferSelect, ctx: SlotRow, now: Date): Hold {
  return {
    id: h.id,
    status: h.status as Hold["status"],
    pax: h.pax,
    expiresAt: h.expiresAt.toISOString(),
    expiresInSeconds: Math.max(0, Math.floor((h.expiresAt.getTime() - now.getTime()) / 1000)),
    slot: slotSummary(ctx),
    amountPaise: ctx.type.pricePaise * h.pax,
  };
}

function bookingDto(
  b: typeof bookings.$inferSelect,
  attendees: Attendee[],
  ctx: SlotRow,
  now: Date,
): Booking {
  const deadline = cancelDeadline(ctx.slot.startsAt, ctx.type.cancellationCutoffMinutes);
  return {
    ref: b.ref,
    status: b.status as BookingStatus,
    pax: b.pax,
    admitted: b.admitted,
    attendees,
    slot: slotSummary(ctx),
    createdAt: b.createdAt.toISOString(),
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
    cancelReason: b.cancelReason,
    cancellable: b.status === "CONFIRMED" && b.admitted === 0 && now < deadline,
    cancelBefore: deadline.toISOString(),
    amountPaise: b.amountPaise,
  };
}
