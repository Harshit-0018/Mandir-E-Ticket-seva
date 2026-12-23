import { Inject, Injectable } from "@nestjs/common";
import {
  type AvailabilityCalendar,
  type AvailabilityDay,
  type DayAvailability,
  fromMinutes,
  type PublicDarshanTypes,
  type PublicSlot,
  remainingBucket,
  SCHEDULABLE_BOOKING_MODES,
  type SupportedLocale,
} from "@mds/contracts";
import { and, asc, eq, gt, gte, inArray, lte, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { PauseService } from "../../operations/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { addDays, istToday, utcToIstMinute } from "../domain/materialiser.js";
import { darshanTypes, scheduleExceptions, slotInventory, slots } from "../infra/schema.js";

/**
 * Public, read-only availability. Only published (ACTIVE) temples whose booking mode is NATIVE or DEMO,
 * and only ACTIVE darshan types. Exact counts stay internal; devotees see a remaining-capacity bucket.
 */
@Injectable()
export class AvailabilityService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(PauseService) private readonly pauses: PauseService,
  ) {}

  async darshanTypes(slug: string, locale: SupportedLocale): Promise<PublicDarshanTypes> {
    const temple = await this.publicTemple(slug);
    const rows = await this.db
      .select()
      .from(darshanTypes)
      .where(and(eq(darshanTypes.templeId, temple.id), eq(darshanTypes.status, "ACTIVE")))
      .orderBy(asc(darshanTypes.sortOrder), asc(darshanTypes.nameEn));
    return {
      items: rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: localName(r, locale),
        description: localDescription(r, locale),
        durationMinutes: r.durationMinutes,
        maxGroupSize: r.maxGroupSize,
        bookingWindowDays: r.bookingWindowDays,
        pricePaise: r.pricePaise,
      })),
    };
  }

  async calendar(slug: string, typeId: string): Promise<AvailabilityCalendar> {
    const type = await this.publicType(slug, typeId);
    const now = this.clock.now();
    const from = istToday(now);
    const to = addDays(from, type.bookingWindowDays - 1);
    const [perDay, exceptions] = await Promise.all([
      this.db
        .select({
          date: slots.localDate,
          capacity: sql<number>`sum(${slotInventory.capacity})::int`,
          taken: sql<number>`sum(${slotInventory.held} + ${slotInventory.booked})::int`,
        })
        .from(slots)
        .innerJoin(slotInventory, eq(slotInventory.slotId, slots.id))
        .where(
          and(
            eq(slots.darshanTypeId, typeId),
            eq(slots.status, "OPEN"),
            gt(slots.startsAt, now),
            gte(slots.localDate, from),
            lte(slots.localDate, to),
          ),
        )
        .groupBy(slots.localDate),
      this.exceptionsBetween(typeId, from, to),
    ]);
    const byDate = new Map(perDay.map((d) => [d.date, d]));
    const days: AvailabilityDay[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const exc = exceptions.get(date);
      const d = byDate.get(date);
      let state: AvailabilityDay["state"];
      if (exc?.kind === "CLOSED") state = "CLOSED";
      else if (!d) state = "NO_SLOTS";
      else {
        const bucket = remainingBucket(d.capacity, d.taken);
        state = bucket === "NONE" ? "FULL" : bucket === "FEW" ? "FILLING_FAST" : "AVAILABLE";
      }
      days.push({ date, state, note: exc?.reason ?? null });
    }
    return { darshanTypeId: typeId, days };
  }

  async day(slug: string, typeId: string, date: string, minimumPlaces = 0): Promise<DayAvailability> {
    const type = await this.publicType(slug, typeId);
    const now = this.clock.now();
    const [rows, exceptions, pause] = await Promise.all([
      this.db
        .select({ s: slots, i: slotInventory })
        .from(slots)
        .innerJoin(slotInventory, eq(slotInventory.slotId, slots.id))
        .where(
          and(
            eq(slots.darshanTypeId, typeId),
            eq(slots.localDate, date),
            eq(slots.status, "OPEN"),
            gt(slots.startsAt, now),
          ),
        )
        .orderBy(asc(slots.startsAt)),
      this.exceptionsBetween(typeId, date, date),
      this.pauses.blocking(this.db, type.templeId, typeId, now),
    ]);
    return {
      darshanTypeId: typeId,
      date,
      note: exceptions.get(date)?.reason ?? null,
      pause,
      slots: rows
        .filter(({ i }) => i.capacity - i.held - i.booked >= minimumPlaces)
        .map(({ s, i }) => {
          const bucket = remainingBucket(i.capacity, i.held + i.booked);
          return {
            slotId: s.id,
            startsAt: s.startsAt.toISOString(),
            localStart: fromMinutes(utcToIstMinute(s.localDate, s.startsAt)),
            localEnd: fromMinutes(utcToIstMinute(s.localDate, s.endsAt)),
            state: bucket === "NONE" ? "FULL" : bucket === "FEW" ? "FILLING_FAST" : "AVAILABLE",
            remainingBucket: bucket,
          };
        }),
    };
  }

  /** Open future slots of a day with their load, for crowd-aware recommendations (internal: exact counts). */
  async slotsWithLoad(
    slug: string,
    typeId: string,
    date: string,
  ): Promise<{
    templeId: string;
    slots: {
      id: string;
      startsAt: Date;
      endsAt: Date;
      localStart: string;
      localEnd: string;
      capacity: number;
      taken: number;
    }[];
  }> {
    const type = await this.publicType(slug, typeId);
    const rows = await this.db
      .select({ s: slots, i: slotInventory })
      .from(slots)
      .innerJoin(slotInventory, eq(slotInventory.slotId, slots.id))
      .where(
        and(
          eq(slots.darshanTypeId, typeId),
          eq(slots.localDate, date),
          eq(slots.status, "OPEN"),
          gt(slots.startsAt, this.clock.now()),
        ),
      )
      .orderBy(asc(slots.startsAt));
    return {
      templeId: type.templeId,
      slots: rows.map(({ s, i }) => ({
        id: s.id,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        localStart: fromMinutes(utcToIstMinute(s.localDate, s.startsAt)),
        localEnd: fromMinutes(utcToIstMinute(s.localDate, s.endsAt)),
        capacity: i.capacity,
        taken: i.held + i.booked,
      })),
    };
  }

  /** A single open, future slot of a published schedulable temple (404 otherwise). */
  async slot(slotId: string, locale: SupportedLocale): Promise<PublicSlot> {
    const now = this.clock.now();
    const [row] = await this.db
      .select({ s: slots, i: slotInventory, type: darshanTypes, temple: temples })
      .from(slots)
      .innerJoin(slotInventory, eq(slotInventory.slotId, slots.id))
      .innerJoin(darshanTypes, eq(darshanTypes.id, slots.darshanTypeId))
      .innerJoin(temples, eq(temples.id, slots.templeId))
      .where(
        and(
          eq(slots.id, slotId),
          eq(slots.status, "OPEN"),
          gt(slots.startsAt, now),
          eq(darshanTypes.status, "ACTIVE"),
          eq(temples.directoryVisible, true),
          eq(temples.status, "ACTIVE"),
          inArray(temples.bookingMode, [...SCHEDULABLE_BOOKING_MODES]),
        ),
      );
    if (!row)
      throw new AppException(
        "NOT_FOUND",
        404,
        "Slot not found",
        "This slot is not available. Choose another time.",
      );
    const { s, i, type, temple } = row;
    const bucket = remainingBucket(i.capacity, i.held + i.booked);
    return {
      slotId: s.id,
      startsAt: s.startsAt.toISOString(),
      endsAt: s.endsAt.toISOString(),
      localDate: s.localDate,
      localStart: fromMinutes(utcToIstMinute(s.localDate, s.startsAt)),
      localEnd: fromMinutes(utcToIstMinute(s.localDate, s.endsAt)),
      state: bucket === "NONE" ? "FULL" : bucket === "FEW" ? "FILLING_FAST" : "AVAILABLE",
      remainingBucket: bucket,
      temple: { slug: temple.slug, name: temple.name, bookingMode: temple.bookingMode as "NATIVE" | "DEMO" },
      darshanType: {
        id: type.id,
        name: localName(type, locale),
        description: localDescription(type, locale),
        durationMinutes: type.durationMinutes,
        maxGroupSize: type.maxGroupSize,
        pricePaise: type.pricePaise,
      },
    };
  }

  private async exceptionsBetween(typeId: string, from: string, to: string) {
    const rows = await this.db
      .select({
        date: scheduleExceptions.date,
        kind: scheduleExceptions.kind,
        reason: scheduleExceptions.reason,
      })
      .from(scheduleExceptions)
      .where(
        and(
          eq(scheduleExceptions.darshanTypeId, typeId),
          gte(scheduleExceptions.date, from),
          lte(scheduleExceptions.date, to),
        ),
      );
    return new Map(rows.map((r) => [r.date, r]));
  }

  private async publicTemple(slug: string) {
    const [t] = await this.db
      .select({ id: temples.id })
      .from(temples)
      .where(
        and(
          eq(temples.slug, slug),
          eq(temples.directoryVisible, true),
          eq(temples.status, "ACTIVE"),
          inArray(temples.bookingMode, [...SCHEDULABLE_BOOKING_MODES]),
        ),
      );
    if (!t) throw new AppException("NOT_FOUND", 404, "Temple not found");
    return t;
  }

  private async publicType(slug: string, typeId: string) {
    const temple = await this.publicTemple(slug);
    const [type] = await this.db
      .select()
      .from(darshanTypes)
      .where(
        and(
          eq(darshanTypes.id, typeId),
          eq(darshanTypes.templeId, temple.id),
          eq(darshanTypes.status, "ACTIVE"),
        ),
      );
    if (!type) throw new AppException("NOT_FOUND", 404, "Darshan type not found");
    return type;
  }
}

type Named = {
  nameEn: string;
  nameHi: string | null;
  nameTa: string | null;
  nameTe: string | null;
  descriptionEn: string | null;
  descriptionHi: string | null;
  descriptionTa: string | null;
  descriptionTe: string | null;
};

/** Darshan type name in the reader's language, falling back to English. */
function localName(t: Named, locale: SupportedLocale): string {
  return (
    (locale === "hi" ? t.nameHi : locale === "ta" ? t.nameTa : locale === "te" ? t.nameTe : null) || t.nameEn
  );
}

function localDescription(t: Named, locale: SupportedLocale): string | null {
  return (
    (locale === "hi"
      ? t.descriptionHi
      : locale === "ta"
        ? t.descriptionTa
        : locale === "te"
          ? t.descriptionTe
          : null) ||
    t.descriptionEn ||
    null
  );
}
