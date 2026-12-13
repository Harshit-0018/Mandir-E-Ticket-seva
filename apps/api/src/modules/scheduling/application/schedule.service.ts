import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  type CreateTemplatesBody,
  type DarshanType,
  type DarshanTypeInput,
  type DarshanTypeSchedule,
  fromMinutes,
  type MaterialiseResult,
  SCHEDULABLE_BOOKING_MODES,
  type ScheduleException,
  type ScheduleExceptionInput,
  type ScheduleOverview,
  type ScheduleTemplate,
  type Slot,
  type SlotList,
  toMinutes,
  type UpdateTemplateBody,
} from "@mds/contracts";
import { and, asc, eq, gt, gte, lte, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { PG_UNIQUE_VIOLATION, pgErrorCode, type Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import {
  addDays,
  desiredSlots,
  type ExceptionRule,
  istToday,
  reconcile,
  utcToIstMinute,
  type WindowRule,
} from "../domain/materialiser.js";
import {
  darshanTypes,
  scheduleExceptions,
  scheduleTemplates,
  slotInventory,
  slots,
} from "../infra/schema.js";

const PG_EXCLUSION_VIOLATION = "23P01";
type Actor = Pick<Principal, "userId" | "email">;
type TypeRow = typeof darshanTypes.$inferSelect;

@Injectable()
export class ScheduleService {
  private readonly log = new Logger(ScheduleService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  // ---------- darshan types ----------

  async overview(templeId: string): Promise<ScheduleOverview> {
    const temple = await this.requireTemple(this.db, templeId);
    const rows = await this.db
      .select()
      .from(darshanTypes)
      .where(eq(darshanTypes.templeId, templeId))
      .orderBy(asc(darshanTypes.sortOrder), asc(darshanTypes.nameEn));
    return {
      templeId,
      bookingMode: temple.bookingMode,
      schedulable: isSchedulable(temple.bookingMode),
      darshanTypes: rows.map(typeDto),
    };
  }

  async createType(
    templeId: string,
    actor: Actor,
    input: DarshanTypeInput,
    requestId?: string,
  ): Promise<DarshanType> {
    return this.db.transaction(async (tx) => {
      const temple = await this.requireTemple(tx, templeId);
      if (!isSchedulable(temple.bookingMode)) {
        throw new AppException(
          "BOOKING_MODE_NOT_SUPPORTED",
          409,
          "Schedules are only for temples that take bookings here",
          `This temple's booking mode is ${temple.bookingMode}. Darshan types and slots exist only for NATIVE and DEMO temples.`,
        );
      }
      assertPriceAllowed(temple.bookingMode, input.pricePaise);
      const [row] = await tx
        .insert(darshanTypes)
        .values({ templeId, ...typeColumns(input), createdBy: actor.userId })
        .returning()
        .catch(uniqueToConflict("A darshan type with this code already exists"));
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "schedule.darshan_type_created",
        entity: "darshan_type",
        entityId: row!.id,
        after: { code: input.code, nameEn: input.nameEn },
        requestId,
      });
      return typeDto(row!);
    });
  }

  async updateType(
    templeId: string,
    typeId: string,
    actor: Actor,
    input: DarshanTypeInput,
    requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    await this.db.transaction(async (tx) => {
      const before = await this.lockType(tx, templeId, typeId);
      const [mode] = await tx
        .select({ m: temples.bookingMode })
        .from(temples)
        .where(eq(temples.id, templeId));
      assertPriceAllowed(mode?.m ?? "", input.pricePaise);
      const [row] = await tx
        .update(darshanTypes)
        .set({ ...typeColumns(input), updatedAt: new Date() })
        .where(eq(darshanTypes.id, typeId))
        .returning()
        .catch(uniqueToConflict("A darshan type with this code already exists"));
      const result = row!.status === "ACTIVE" ? await this.materialise(tx, row!) : null;
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "schedule.darshan_type_updated",
        entity: "darshan_type",
        entityId: typeId,
        before: { ...typeColumns(typeDto(before)) },
        after: { ...typeColumns(input), materialised: result },
        requestId,
      });
    });
    return this.getSchedule(templeId, typeId);
  }

  async setStatus(
    templeId: string,
    typeId: string,
    actor: Actor,
    status: "ACTIVE" | "INACTIVE",
    requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    await this.db.transaction(async (tx) => {
      const type = await this.lockType(tx, templeId, typeId);
      if (status === "ACTIVE") {
        const [{ n } = { n: 0 }] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(scheduleTemplates)
          .where(eq(scheduleTemplates.darshanTypeId, typeId));
        if (n === 0) {
          throw new AppException(
            "CONFLICT",
            409,
            "Add at least one weekly time window before activating",
            "Add at least one weekly time window before activating this darshan type.",
          );
        }
      }
      const [row] = await tx
        .update(darshanTypes)
        .set({ status, updatedAt: new Date() })
        .where(eq(darshanTypes.id, typeId))
        .returning();
      const result = await this.materialise(tx, row!);
      await this.audit.record(tx, {
        actor,
        templeId,
        action: status === "ACTIVE" ? "schedule.darshan_type_activated" : "schedule.darshan_type_deactivated",
        entity: "darshan_type",
        entityId: typeId,
        before: { status: type.status },
        after: { status, materialised: result },
        requestId,
      });
    });
    return this.getSchedule(templeId, typeId);
  }

  async getSchedule(templeId: string, typeId: string): Promise<DarshanTypeSchedule> {
    const type = await this.requireType(this.db, templeId, typeId);
    const today = istToday(this.clock.now());
    const [templateRows, exceptionRows, counts] = await Promise.all([
      this.db
        .select()
        .from(scheduleTemplates)
        .where(eq(scheduleTemplates.darshanTypeId, typeId))
        .orderBy(
          asc(scheduleTemplates.weekday),
          asc(scheduleTemplates.startMinute),
          asc(scheduleTemplates.validFrom),
        ),
      this.db
        .select()
        .from(scheduleExceptions)
        .where(and(eq(scheduleExceptions.darshanTypeId, typeId), gte(scheduleExceptions.date, today)))
        .orderBy(asc(scheduleExceptions.date)),
      this.db
        .select({
          open: sql<number>`count(*) filter (where ${slots.status} = 'OPEN')::int`,
          review: sql<number>`count(*) filter (where ${slots.needsReview})::int`,
        })
        .from(slots)
        .where(and(eq(slots.darshanTypeId, typeId), gt(slots.startsAt, this.clock.now()))),
    ]);
    return {
      darshanType: typeDto(type),
      templates: templateRows.map(templateDto),
      exceptions: exceptionRows.map(exceptionDto),
      upcoming: {
        from: today,
        to: addDays(today, type.bookingWindowDays - 1),
        openSlots: counts[0]?.open ?? 0,
        needsReview: counts[0]?.review ?? 0,
      },
      lastChange: (type.lastChange as MaterialiseResult | null) ?? null,
    };
  }

  // ---------- weekly templates ----------

  async addTemplates(
    templeId: string,
    typeId: string,
    actor: Actor,
    body: CreateTemplatesBody,
    requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    await this.db.transaction(async (tx) => {
      const type = await this.lockType(tx, templeId, typeId);
      const rows = await tx
        .insert(scheduleTemplates)
        .values(
          body.weekdays.map((weekday) => ({
            templeId,
            darshanTypeId: typeId,
            weekday,
            ...templateColumns(body),
          })),
        )
        .returning({ id: scheduleTemplates.id })
        .catch(overlapToConflict);
      const result = type.status === "ACTIVE" ? await this.materialise(tx, type) : null;
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "schedule.templates_added",
        entity: "darshan_type",
        entityId: typeId,
        after: { ...body, templateIds: rows.map((r) => r.id), materialised: result },
        requestId,
      });
    });
    return this.getSchedule(templeId, typeId);
  }

  async updateTemplate(
    templeId: string,
    typeId: string,
    templateId: string,
    actor: Actor,
    body: UpdateTemplateBody,
    requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    await this.db.transaction(async (tx) => {
      const type = await this.lockType(tx, templeId, typeId);
      const before = await this.requireTemplate(tx, typeId, templateId);
      await tx
        .update(scheduleTemplates)
        .set({ ...templateColumns(body), updatedAt: new Date() })
        .where(eq(scheduleTemplates.id, templateId))
        .catch(overlapToConflict);
      const result = type.status === "ACTIVE" ? await this.materialise(tx, type) : null;
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "schedule.template_updated",
        entity: "schedule_template",
        entityId: templateId,
        before: templateDto(before),
        after: { ...body, materialised: result },
        requestId,
      });
    });
    return this.getSchedule(templeId, typeId);
  }

  async deleteTemplate(
    templeId: string,
    typeId: string,
    templateId: string,
    actor: Actor,
    requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    await this.db.transaction(async (tx) => {
      const type = await this.lockType(tx, templeId, typeId);
      const before = await this.requireTemplate(tx, typeId, templateId);
      await tx.delete(scheduleTemplates).where(eq(scheduleTemplates.id, templateId));
      const result = type.status === "ACTIVE" ? await this.materialise(tx, type) : null;
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "schedule.template_deleted",
        entity: "schedule_template",
        entityId: templateId,
        before: templateDto(before),
        after: { materialised: result },
        requestId,
      });
    });
    return this.getSchedule(templeId, typeId);
  }

  // ---------- date exceptions ----------

  async addException(
    templeId: string,
    typeId: string,
    actor: Actor,
    body: ScheduleExceptionInput,
    requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    const today = istToday(this.clock.now());
    if (body.date < today) {
      throw new AppException(
        "VALIDATION_FAILED",
        400,
        "Date is in the past",
        "Choose today or a later date.",
        [{ path: "date", message: "Choose today or a later date" }],
      );
    }
    await this.db.transaction(async (tx) => {
      const type = await this.lockType(tx, templeId, typeId);
      const [row] = await tx
        .insert(scheduleExceptions)
        .values({
          templeId,
          darshanTypeId: typeId,
          date: body.date,
          kind: body.kind,
          capacityPercent: body.capacityPercent ?? null,
          windows: body.windows ?? null,
          reason: body.reason,
          createdBy: actor.userId,
        })
        .returning({ id: scheduleExceptions.id })
        .catch(uniqueToConflict("This date already has an exception. Remove it first to change it."));
      const result = type.status === "ACTIVE" ? await this.materialise(tx, type) : null;
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "schedule.exception_added",
        entity: "schedule_exception",
        entityId: row!.id,
        after: { ...body, materialised: result },
        requestId,
      });
    });
    return this.getSchedule(templeId, typeId);
  }

  async deleteException(
    templeId: string,
    typeId: string,
    exceptionId: string,
    actor: Actor,
    requestId?: string,
  ): Promise<DarshanTypeSchedule> {
    await this.db.transaction(async (tx) => {
      const type = await this.lockType(tx, templeId, typeId);
      const [before] = await tx
        .delete(scheduleExceptions)
        .where(and(eq(scheduleExceptions.id, exceptionId), eq(scheduleExceptions.darshanTypeId, typeId)))
        .returning();
      if (!before) throw new AppException("NOT_FOUND", 404, "Exception not found");
      const result = type.status === "ACTIVE" ? await this.materialise(tx, type) : null;
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "schedule.exception_removed",
        entity: "schedule_exception",
        entityId: exceptionId,
        before: exceptionDto(before),
        after: { materialised: result },
        requestId,
      });
    });
    return this.getSchedule(templeId, typeId);
  }

  // ---------- slots ----------

  async listSlots(templeId: string, date: string, typeId?: string): Promise<SlotList> {
    await this.requireTemple(this.db, templeId);
    const rows = await this.db
      .select({ s: slots, i: slotInventory })
      .from(slots)
      .innerJoin(slotInventory, eq(slotInventory.slotId, slots.id))
      .where(
        and(
          eq(slots.templeId, templeId),
          eq(slots.localDate, date),
          typeId ? eq(slots.darshanTypeId, typeId) : undefined,
        ),
      )
      .orderBy(asc(slots.startsAt));
    return { date, items: rows.map(({ s, i }) => slotDto(s, i)) };
  }

  async acknowledgeSlot(templeId: string, slotId: string, actor: Actor, requestId?: string): Promise<Slot> {
    return this.db.transaction(async (tx) => {
      const [s] = await tx
        .update(slots)
        .set({ needsReview: false, reviewReason: null, updatedAt: new Date() })
        .where(and(eq(slots.id, slotId), eq(slots.templeId, templeId), eq(slots.needsReview, true)))
        .returning();
      if (!s) throw new AppException("NOT_FOUND", 404, "No slot awaiting review with this id");
      const [i] = await tx.select().from(slotInventory).where(eq(slotInventory.slotId, slotId));
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "schedule.slot_review_acknowledged",
        entity: "slot",
        entityId: slotId,
        requestId,
      });
      return slotDto(s, i!);
    });
  }

  // ---------- materialisation ----------

  /**
   * Bring a darshan type's future slots in line with its schedule, inside the caller's transaction.
   * The type row must already be locked (FOR UPDATE) by the caller.
   */
  async materialise(tx: Tx, type: TypeRow): Promise<MaterialiseResult> {
    const now = this.clock.now();
    const from = istToday(now);
    const to = addDays(from, type.bookingWindowDays - 1);
    const active = type.status === "ACTIVE";

    const [templateRows, exceptionRows, existing] = await Promise.all([
      active ? tx.select().from(scheduleTemplates).where(eq(scheduleTemplates.darshanTypeId, type.id)) : [],
      active
        ? tx
            .select()
            .from(scheduleExceptions)
            .where(
              and(
                eq(scheduleExceptions.darshanTypeId, type.id),
                gte(scheduleExceptions.date, from),
                lte(scheduleExceptions.date, to),
              ),
            )
        : [],
      tx
        .select({ s: slots, i: slotInventory })
        .from(slots)
        .innerJoin(slotInventory, eq(slotInventory.slotId, slots.id))
        .where(and(eq(slots.darshanTypeId, type.id), gt(slots.startsAt, now)))
        .for("update"),
    ]);

    const desired = desiredSlots(
      templateRows.map((t) => ({ ...t, validTo: t.validTo ?? null })),
      exceptionRows.map((e): ExceptionRule => ({
        date: e.date,
        kind: e.kind as ExceptionRule["kind"],
        capacityPercent: e.capacityPercent,
        windows: e.windows ? (e.windows as WindowJson[]).map(windowFromJson) : null,
      })),
      from,
      to,
    );
    const changes = reconcile(
      desired,
      existing.map(({ s, i }) => ({
        id: s.id,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        status: s.status as "OPEN" | "CLOSED",
        capacity: i.capacity,
        held: i.held,
        booked: i.booked,
        needsReview: s.needsReview,
      })),
      now,
    );

    const result: MaterialiseResult = { from, to, created: 0, updated: 0, removed: 0, flagged: 0 };
    const creates = changes.flatMap((c) => (c.kind === "create" ? [c.slot] : []));
    for (let i = 0; i < creates.length; i += 500) {
      const batch = creates.slice(i, i + 500);
      const inserted = await tx
        .insert(slots)
        .values(
          batch.map((d) => ({
            templeId: type.templeId,
            darshanTypeId: type.id,
            startsAt: d.startsAt,
            endsAt: d.endsAt,
            localDate: d.localDate,
          })),
        )
        .returning({ id: slots.id, startsAt: slots.startsAt });
      const capByStart = new Map(batch.map((d) => [d.startsAt.getTime(), d.capacity]));
      await tx
        .insert(slotInventory)
        .values(inserted.map((r) => ({ slotId: r.id, capacity: capByStart.get(r.startsAt.getTime())! })));
      result.created += inserted.length;
    }
    for (const c of changes) {
      if (c.kind === "update") {
        await tx
          .update(slots)
          .set({
            endsAt: c.endsAt,
            status: "OPEN",
            updatedAt: now,
            ...(c.flag ? { needsReview: true, reviewReason: c.flag } : {}),
          })
          .where(eq(slots.id, c.id));
        await tx
          .update(slotInventory)
          .set({ capacity: c.capacity, version: sql`${slotInventory.version} + 1` })
          .where(eq(slotInventory.slotId, c.id));
        result.updated++;
        if (c.flag) result.flagged++;
      } else if (c.kind === "delete") {
        await tx.delete(slots).where(eq(slots.id, c.id));
        result.removed++;
      } else if (c.kind === "close") {
        await tx
          .update(slots)
          .set({ status: "CLOSED", needsReview: true, reviewReason: c.flag, updatedAt: now })
          .where(eq(slots.id, c.id));
        result.flagged++;
      }
    }

    await tx
      .update(darshanTypes)
      .set({ materialisedThrough: active ? to : null, lastChange: result })
      .where(eq(darshanTypes.id, type.id));
    return result;
  }

  /** Re-run materialisation for one darshan type in its own transaction (sweeper, seed, tests). */
  async rematerialise(typeId: string): Promise<MaterialiseResult> {
    return this.db.transaction(async (tx) => {
      const [type] = await tx.select().from(darshanTypes).where(eq(darshanTypes.id, typeId)).for("update");
      if (!type) throw new AppException("NOT_FOUND", 404, "Darshan type not found");
      return this.materialise(tx, type);
    });
  }

  /**
   * Daily roll-forward: extend every active darshan type whose slots end before its booking window
   * does. Safe with several workers (SKIP LOCKED) and catches up automatically after downtime.
   */
  async sweep(limit = 50): Promise<number> {
    const now = this.clock.now();
    const today = istToday(now);
    let done = 0;
    for (;;) {
      const progressed = await this.db.transaction(async (tx) => {
        const [type] = await tx
          .select()
          .from(darshanTypes)
          .where(
            and(
              eq(darshanTypes.status, "ACTIVE"),
              sql`(${darshanTypes.materialisedThrough} is null
                   or ${darshanTypes.materialisedThrough} < (${today}::date + ${darshanTypes.bookingWindowDays} - 1))`,
            ),
          )
          .limit(1)
          .for("update", { skipLocked: true });
        if (!type) return false;
        const result = await this.materialise(tx, type);
        if (result.created + result.updated + result.removed + result.flagged > 0) {
          await this.audit.record(tx, {
            actor: null,
            templeId: type.templeId,
            action: "schedule.window_extended",
            entity: "darshan_type",
            entityId: type.id,
            after: { ...result },
          });
        }
        return true;
      });
      if (!progressed) break;
      if (++done >= limit) break;
    }
    if (done > 0) this.log.log(`Extended slot windows for ${done} darshan type(s)`);
    return done;
  }

  // ---------- helpers ----------

  private async requireTemple(db: Database | Tx, templeId: string) {
    const [t] = await db.select().from(temples).where(eq(temples.id, templeId));
    if (!t) throw new AppException("NOT_FOUND", 404, "Temple not found");
    return t;
  }

  private async requireType(db: Database | Tx, templeId: string, typeId: string): Promise<TypeRow> {
    const [t] = await db
      .select()
      .from(darshanTypes)
      .where(and(eq(darshanTypes.id, typeId), eq(darshanTypes.templeId, templeId)));
    if (!t) throw new AppException("NOT_FOUND", 404, "Darshan type not found");
    return t;
  }

  private async lockType(tx: Tx, templeId: string, typeId: string): Promise<TypeRow> {
    const [t] = await tx
      .select()
      .from(darshanTypes)
      .where(and(eq(darshanTypes.id, typeId), eq(darshanTypes.templeId, templeId)))
      .for("update");
    if (!t) throw new AppException("NOT_FOUND", 404, "Darshan type not found");
    return t;
  }

  private async requireTemplate(tx: Tx, typeId: string, templateId: string) {
    const [t] = await tx
      .select()
      .from(scheduleTemplates)
      .where(and(eq(scheduleTemplates.id, templateId), eq(scheduleTemplates.darshanTypeId, typeId)));
    if (!t) throw new AppException("NOT_FOUND", 404, "Time window not found");
    return t;
  }
}

// ---------- mapping ----------

export function isSchedulable(mode: string): boolean {
  return (SCHEDULABLE_BOOKING_MODES as readonly string[]).includes(mode);
}

interface WindowJson {
  startTime: string;
  endTime: string;
  slotMinutes: number;
  capacity: number;
}
const windowFromJson = (w: WindowJson): WindowRule => ({
  startMinute: toMinutes(w.startTime),
  endMinute: toMinutes(w.endTime),
  slotMinutes: w.slotMinutes,
  capacity: w.capacity,
});

/** Paid darshan is for demo temples only until live payments for real temples are approved (ADR-047). */
function assertPriceAllowed(bookingMode: string, pricePaise: number) {
  if (pricePaise > 0 && bookingMode !== "DEMO") {
    throw new AppException(
      "BOOKING_MODE_NOT_SUPPORTED",
      422,
      "Paid darshan is not available yet",
      "Prices can be set on demo temples only for now. Real temples take free bookings until payments are approved.",
      [{ path: "pricePaise", message: "Demo temples only for now" }],
    );
  }
}

function typeColumns(i: DarshanTypeInput) {
  return {
    code: i.code,
    nameEn: i.nameEn,
    nameHi: i.nameHi ?? null,
    nameTa: i.nameTa ?? null,
    nameTe: i.nameTe ?? null,
    descriptionEn: i.descriptionEn ?? null,
    descriptionHi: i.descriptionHi ?? null,
    descriptionTa: i.descriptionTa ?? null,
    descriptionTe: i.descriptionTe ?? null,
    durationMinutes: i.durationMinutes,
    maxGroupSize: i.maxGroupSize,
    bookingWindowDays: i.bookingWindowDays,
    cancellationCutoffMinutes: i.cancellationCutoffMinutes,
    sortOrder: i.sortOrder,
    pricePaise: i.pricePaise,
  };
}

function typeDto(r: TypeRow): DarshanType {
  return {
    id: r.id,
    templeId: r.templeId,
    code: r.code,
    nameEn: r.nameEn,
    ...(r.nameHi ? { nameHi: r.nameHi } : {}),
    ...(r.nameTa ? { nameTa: r.nameTa } : {}),
    ...(r.nameTe ? { nameTe: r.nameTe } : {}),
    ...(r.descriptionEn ? { descriptionEn: r.descriptionEn } : {}),
    ...(r.descriptionHi ? { descriptionHi: r.descriptionHi } : {}),
    ...(r.descriptionTa ? { descriptionTa: r.descriptionTa } : {}),
    ...(r.descriptionTe ? { descriptionTe: r.descriptionTe } : {}),
    durationMinutes: r.durationMinutes,
    maxGroupSize: r.maxGroupSize,
    bookingWindowDays: r.bookingWindowDays,
    cancellationCutoffMinutes: r.cancellationCutoffMinutes,
    sortOrder: r.sortOrder,
    pricePaise: r.pricePaise,
    status: r.status as DarshanType["status"],
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function templateColumns(b: UpdateTemplateBody) {
  return {
    startMinute: toMinutes(b.startTime),
    endMinute: toMinutes(b.endTime),
    slotMinutes: b.slotMinutes,
    capacity: b.capacity,
    validFrom: b.validFrom,
    validTo: b.validTo,
  };
}

function templateDto(r: typeof scheduleTemplates.$inferSelect): ScheduleTemplate {
  return {
    id: r.id,
    darshanTypeId: r.darshanTypeId,
    weekday: r.weekday,
    startTime: fromMinutes(r.startMinute),
    endTime: fromMinutes(r.endMinute),
    slotMinutes: r.slotMinutes,
    capacity: r.capacity,
    validFrom: r.validFrom,
    validTo: r.validTo,
  };
}

function exceptionDto(r: typeof scheduleExceptions.$inferSelect): ScheduleException {
  return {
    id: r.id,
    darshanTypeId: r.darshanTypeId,
    date: r.date,
    kind: r.kind as ScheduleException["kind"],
    capacityPercent: r.capacityPercent,
    windows: (r.windows as WindowJson[] | null) ?? null,
    reason: r.reason,
  };
}

export function slotDto(s: typeof slots.$inferSelect, i: typeof slotInventory.$inferSelect): Slot {
  return {
    id: s.id,
    darshanTypeId: s.darshanTypeId,
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    localDate: s.localDate,
    localStart: fromMinutes(utcToIstMinute(s.localDate, s.startsAt)),
    localEnd: fromMinutes(utcToIstMinute(s.localDate, s.endsAt)),
    capacity: i.capacity,
    held: i.held,
    booked: i.booked,
    status: s.status as Slot["status"],
    needsReview: s.needsReview,
    reviewReason: s.reviewReason,
  };
}

function uniqueToConflict(message: string) {
  return (err: unknown): never => {
    if (pgErrorCode(err) === PG_UNIQUE_VIOLATION) throw new AppException("CONFLICT", 409, message, message);
    throw err;
  };
}

function overlapToConflict(err: unknown): never {
  if (pgErrorCode(err) === PG_EXCLUSION_VIOLATION) {
    throw new AppException(
      "CONFLICT",
      409,
      "Overlapping time window",
      "This time window overlaps another one for the same day and dates. Change the times or the dates.",
    );
  }
  throw err;
}
