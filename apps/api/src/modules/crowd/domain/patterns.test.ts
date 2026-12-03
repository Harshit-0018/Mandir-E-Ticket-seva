import { describe, expect, it } from "vitest";
import { aggregateHourly, istWeekdayHour, patternConfidence, percentile, rankSlots } from "./patterns.js";
import { hash01, simulatedQueue, simulationTicks } from "./simulator.js";

// Monday 7 Dec 2026, 08:00 IST = 02:30 UTC
const MON_8 = new Date("2026-12-07T02:30:00Z");
const hours = (h: number) => h * 3_600_000;

describe("patterns", () => {
  it("uses IST weekday and hour", () => {
    expect(istWeekdayHour(MON_8)).toEqual({ weekday: 1, hour: 8 });
    // 23:00 UTC Sunday is 04:30 IST Monday
    expect(istWeekdayHour(new Date("2026-12-06T23:00:00Z"))).toEqual({ weekday: 1, hour: 4 });
  });

  it("computes interpolated percentiles", () => {
    expect(percentile([10], 0.9)).toBe(10);
    expect(percentile([0, 10, 20, 30, 40], 0.5)).toBe(20);
    expect(percentile([0, 10], 0.9)).toBe(9);
  });

  it("aggregates samples into weekday × hour cells and marks cells with simulated sources", () => {
    const cells = aggregateHourly(
      [
        { asOf: MON_8, wait: 10, sourceIds: ["a"] },
        { asOf: new Date(MON_8.getTime() + 7 * 86_400_000), wait: 30, sourceIds: ["a"] },
        { asOf: new Date(MON_8.getTime() + hours(1)), wait: 5, sourceIds: ["sim"] },
      ],
      new Set(["sim"]),
    );
    expect(cells).toEqual([
      { weekday: 1, hour: 8, p50: 20, p90: 28, n: 2, sourceIds: ["a"], simulated: false },
      { weekday: 1, hour: 9, p50: 5, p90: 5, n: 1, sourceIds: ["sim"], simulated: true },
    ]);
    expect(patternConfidence(cells)).toBeGreaterThan(0);
    expect(patternConfidence([])).toBe(0);
  });
});

describe("slot recommendations (rec-rules-v1)", () => {
  const slot = (id: string, at: Date, capacity: number, taken: number) => ({
    id,
    startsAt: at,
    localStart: "x",
    localEnd: "y",
    capacity,
    taken,
  });
  const s8 = slot("00000000-0000-4000-8000-000000000008", MON_8, 100, 0);
  const s9 = slot("00000000-0000-4000-8000-000000000009", new Date(MON_8.getTime() + hours(1)), 100, 0);
  const s10 = slot("00000000-0000-4000-8000-000000000010", new Date(MON_8.getTime() + hours(2)), 100, 0);

  it("ranks quieter times first using the historical pattern", () => {
    const pattern = new Map([
      ["1:8", { p50: 60, n: 8 }],
      ["1:9", { p50: 20, n: 8 }],
      ["1:10", { p50: 40, n: 8 }],
    ]);
    const r = rankSlots([s8, s9, s10], pattern);
    expect(r.basis).toBe("HISTORICAL_PATTERN");
    expect(r.items.map((i) => i.slotId)).toEqual([s9.id, s10.id, s8.id]);
    expect(r.items[0]!.reasons).toContain("Usually one of the quieter times of the day");
    expect(r.items[0]!.reasons).toContain("Typical wait about 20 minutes");
  });

  it("ignores cells with too few samples and falls back to booking load", () => {
    const pattern = new Map([["1:8", { p50: 60, n: 1 }]]);
    const r = rankSlots([slot("a", MON_8, 100, 90), slot("b", s9.startsAt, 100, 10)], pattern);
    expect(r.basis).toBe("BOOKING_LOAD");
    expect(r.items[0]!.slotId).toBe("b");
  });

  it("never recommends full slots and returns at most three", () => {
    const full = slot("full", MON_8, 10, 10);
    expect(rankSlots([full], new Map()).items).toEqual([]);
    const many = Array.from({ length: 6 }, (_, i) =>
      slot(`s${i}`, new Date(MON_8.getTime() + hours(i)), 10, i),
    );
    expect(rankSlots(many, new Map()).items).toHaveLength(3);
  });
});

describe("demo simulator", () => {
  it("is deterministic and closed at night", () => {
    expect(hash01("x")).toBe(hash01("x"));
    const t = "temple-1";
    expect(simulatedQueue(t, MON_8)).toBe(simulatedQueue(t, MON_8));
    expect(simulatedQueue(t, MON_8)).toBeGreaterThan(0);
    expect(simulatedQueue(t, new Date("2026-12-06T20:00:00Z"))).toBeNull(); // 01:30 IST
  });

  it("produces aligned ticks", () => {
    const ticks = simulationTicks(new Date("2026-12-07T00:10:00Z"), new Date("2026-12-07T01:30:00Z"));
    expect(ticks.map((d) => d.toISOString().slice(11, 16))).toEqual(["00:30", "01:00"]);
  });
});
