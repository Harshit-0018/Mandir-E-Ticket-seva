/**
 * Pure slot materialisation (LLD §4). Given a darshan type's weekly templates and date exceptions,
 * compute the slots that should exist, then reconcile them with the slots that do exist.
 * Rules: past slots are never touched; slots with holds or bookings are never deleted and their
 * capacity never drops below what is already taken — such slots are flagged for review instead.
 * Running it twice in a row yields no changes (idempotent).
 */

/** India Standard Time: UTC+05:30, no daylight saving. */
export const IST_OFFSET_MINUTES = 330;
const DAY_MS = 86_400_000;

export function istToday(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** The UTC instant of `minute` minutes after midnight IST on `date`. */
export function istToUtc(date: string, minute: number): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) + (minute - IST_OFFSET_MINUTES) * 60_000);
}

/** Minutes after IST midnight of a UTC instant, relative to `date` (can be 1440 for a midnight end). */
export function utcToIstMinute(date: string, instant: Date): number {
  return Math.round((instant.getTime() - Date.parse(`${date}T00:00:00Z`)) / 60_000) + IST_OFFSET_MINUTES;
}

export interface WindowRule {
  startMinute: number;
  endMinute: number;
  slotMinutes: number;
  capacity: number;
}
export interface TemplateRule extends WindowRule {
  weekday: number;
  validFrom: string;
  validTo: string | null;
}
export interface ExceptionRule {
  date: string;
  kind: "CLOSED" | "CAPACITY" | "CUSTOM";
  capacityPercent: number | null;
  windows: WindowRule[] | null;
}
export interface DesiredSlot {
  localDate: string;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
}

export function scaleCapacity(capacity: number, percent: number): number {
  return Math.max(1, Math.round((capacity * percent) / 100));
}

/** Every slot that the schedule says should exist from `from` to `to` (inclusive, IST dates). */
export function desiredSlots(
  templates: readonly TemplateRule[],
  exceptions: readonly ExceptionRule[],
  from: string,
  to: string,
): DesiredSlot[] {
  const byDate = new Map(exceptions.map((e) => [e.date, e]));
  const out: DesiredSlot[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const exc = byDate.get(date);
    if (exc?.kind === "CLOSED") continue;
    const weekday = weekdayOf(date);
    const windows: WindowRule[] =
      exc?.kind === "CUSTOM"
        ? (exc.windows ?? [])
        : templates.filter(
            (t) => t.weekday === weekday && t.validFrom <= date && (t.validTo === null || date <= t.validTo),
          );
    const percent = exc?.kind === "CAPACITY" ? (exc.capacityPercent ?? 100) : 100;
    for (const w of [...windows].sort((a, b) => a.startMinute - b.startMinute)) {
      for (let s = w.startMinute; s + w.slotMinutes <= w.endMinute; s += w.slotMinutes) {
        out.push({
          localDate: date,
          startsAt: istToUtc(date, s),
          endsAt: istToUtc(date, s + w.slotMinutes),
          capacity: percent === 100 ? w.capacity : scaleCapacity(w.capacity, percent),
        });
      }
    }
  }
  return out;
}

export interface ExistingSlot {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: "OPEN" | "CLOSED";
  capacity: number;
  held: number;
  booked: number;
  needsReview: boolean;
}

export type SlotChange =
  | { kind: "create"; slot: DesiredSlot }
  | {
      kind: "update";
      id: string;
      endsAt: Date;
      capacity: number;
      status: "OPEN";
      flag: string | null;
    }
  | { kind: "delete"; id: string }
  | { kind: "close"; id: string; flag: string };

/** Changes that turn `existing` into `desired`. Slots starting at or before `now` are left alone. */
export function reconcile(
  desired: readonly DesiredSlot[],
  existing: readonly ExistingSlot[],
  now: Date,
): SlotChange[] {
  const changes: SlotChange[] = [];
  const future = (d: Date) => d.getTime() > now.getTime();
  const existingByStart = new Map(
    existing.filter((e) => future(e.startsAt)).map((e) => [e.startsAt.getTime(), e]),
  );
  const wanted = new Set<number>();

  for (const d of desired) {
    if (!future(d.startsAt)) continue;
    const key = d.startsAt.getTime();
    wanted.add(key);
    const e = existingByStart.get(key);
    if (!e) {
      changes.push({ kind: "create", slot: d });
      continue;
    }
    const taken = e.held + e.booked;
    const capacity = Math.max(d.capacity, taken);
    const flag =
      d.capacity < taken
        ? `New capacity ${d.capacity} is below the ${taken} places already held or booked`
        : null;
    const changed =
      e.capacity !== capacity ||
      e.status !== "OPEN" ||
      e.endsAt.getTime() !== d.endsAt.getTime() ||
      (flag !== null && !e.needsReview);
    if (changed) changes.push({ kind: "update", id: e.id, endsAt: d.endsAt, capacity, status: "OPEN", flag });
  }

  for (const [key, e] of existingByStart) {
    if (wanted.has(key)) continue;
    const taken = e.held + e.booked;
    if (taken === 0) changes.push({ kind: "delete", id: e.id });
    else if (e.status !== "CLOSED" || !e.needsReview)
      changes.push({
        kind: "close",
        id: e.id,
        flag: `Removed from the schedule while ${taken} places were already held or booked`,
      });
  }
  return changes;
}
