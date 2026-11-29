import { describe, expect, it } from "vitest";
import {
  addDays,
  desiredSlots,
  type ExistingSlot,
  istToUtc,
  istToday,
  reconcile,
  scaleCapacity,
  type TemplateRule,
  utcToIstMinute,
  weekdayOf,
} from "./materialiser.js";

const monday = "2026-12-07";
const tpl = (over: Partial<TemplateRule> = {}): TemplateRule => ({
  weekday: 1,
  startMinute: 6 * 60,
  endMinute: 8 * 60,
  slotMinutes: 30,
  capacity: 100,
  validFrom: "2026-01-01",
  validTo: null,
  ...over,
});

describe("IST date helpers", () => {
  it("converts between IST wall time and UTC", () => {
    expect(istToUtc(monday, 6 * 60).toISOString()).toBe("2026-12-07T00:30:00.000Z");
    expect(istToUtc(monday, 0).toISOString()).toBe("2026-12-06T18:30:00.000Z");
    expect(utcToIstMinute(monday, istToUtc(monday, 24 * 60))).toBe(1440);
    expect(istToday(new Date("2026-12-06T19:00:00Z"))).toBe(monday); // 00:30 IST
    expect(weekdayOf(monday)).toBe(1);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("desiredSlots", () => {
  it("expands templates on matching weekdays within validity", () => {
    const slots = desiredSlots(
      [tpl(), tpl({ validFrom: "2027-01-01", startMinute: 600, endMinute: 660 })],
      [],
      monday,
      addDays(monday, 7),
    );
    expect(slots).toHaveLength(8); // 4 slots on each of two Mondays; the 2027 template is not yet valid
    expect(slots[0]).toMatchObject({ localDate: monday, capacity: 100 });
    expect(slots[0]!.startsAt.toISOString()).toBe("2026-12-07T00:30:00.000Z");
    expect(slots[3]!.endsAt.toISOString()).toBe("2026-12-07T02:30:00.000Z");
  });

  it("drops a trailing partial slot", () => {
    expect(desiredSlots([tpl({ endMinute: 6 * 60 + 50 })], [], monday, monday)).toHaveLength(1);
  });

  it("applies closures, capacity changes and custom timings", () => {
    const next = addDays(monday, 7);
    const after = addDays(monday, 14);
    const slots = desiredSlots(
      [tpl()],
      [
        { date: monday, kind: "CLOSED", capacityPercent: null, windows: null },
        { date: next, kind: "CAPACITY", capacityPercent: 50, windows: null },
        {
          date: after,
          kind: "CUSTOM",
          capacityPercent: null,
          windows: [{ startMinute: 1200, endMinute: 1440, slotMinutes: 60, capacity: 10 }],
        },
      ],
      monday,
      after,
    );
    expect(slots.filter((s) => s.localDate === monday)).toHaveLength(0);
    expect(slots.filter((s) => s.localDate === next).every((s) => s.capacity === 50)).toBe(true);
    const custom = slots.filter((s) => s.localDate === after);
    expect(custom.map((s) => s.capacity)).toEqual([10, 10, 10, 10]);
    expect(custom.at(-1)!.endsAt.toISOString()).toBe(istToUtc(after, 1440).toISOString());
  });

  it("never scales capacity to zero", () => {
    expect(scaleCapacity(3, 1)).toBe(1);
    expect(scaleCapacity(100, 150)).toBe(150);
  });
});

describe("reconcile", () => {
  const now = new Date("2026-12-06T00:00:00Z");
  const desired = desiredSlots([tpl()], [], monday, monday);
  const asExisting = (over: Partial<ExistingSlot> = {}): ExistingSlot[] =>
    desired.map((d, i) => ({
      id: `s${i}`,
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      status: "OPEN",
      capacity: d.capacity,
      held: 0,
      booked: 0,
      needsReview: false,
      ...over,
    }));

  it("creates missing slots and is idempotent", () => {
    expect(reconcile(desired, [], now).filter((c) => c.kind === "create")).toHaveLength(4);
    expect(reconcile(desired, asExisting(), now)).toEqual([]);
  });

  it("deletes empty slots that are no longer scheduled", () => {
    expect(reconcile([], asExisting(), now)).toEqual(
      ["s0", "s1", "s2", "s3"].map((id) => ({ kind: "delete", id })),
    );
  });

  it("closes and flags taken slots instead of deleting them, once", () => {
    const taken = asExisting({ booked: 2 });
    const changes = reconcile([], taken, now);
    expect(changes.every((c) => c.kind === "close")).toBe(true);
    const afterClose = taken.map((s) => ({ ...s, status: "CLOSED" as const, needsReview: true }));
    expect(reconcile([], afterClose, now)).toEqual([]);
  });

  it("never reduces capacity below what is taken, and flags it", () => {
    const lower = desired.map((d) => ({ ...d, capacity: 5 }));
    const [first] = reconcile(lower, asExisting({ held: 3, booked: 5 }), now);
    expect(first).toMatchObject({
      kind: "update",
      capacity: 8,
      flag: expect.stringContaining("below the 8"),
    });
  });

  it("reopens a closed slot that is scheduled again", () => {
    const [c] = reconcile(desired, asExisting({ status: "CLOSED" }), now);
    expect(c).toMatchObject({ kind: "update", status: "OPEN", flag: null });
  });

  it("leaves past slots alone", () => {
    const later = new Date(desired[3]!.startsAt.getTime());
    expect(reconcile([], asExisting(), later)).toEqual([]);
  });
});
