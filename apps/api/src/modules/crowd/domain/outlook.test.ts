import type { TimingRow } from "@mds/contracts";
import { describe, expect, it } from "vitest";
import {
  adviceFor,
  buildOutlook,
  calmestWindow,
  type ExpectedIn,
  openHours,
  openState,
  type OutlookInput,
  roundRange,
  selectNow,
  type SnapshotIn,
  sourceOf,
} from "./outlook.js";

// 11:20 IST on Wednesday 9 Dec 2026.
const NOW = new Date("2026-12-09T05:50:00Z");
const T = { moderate: 30, high: 60, veryHigh: 120 };
const timings: TimingRow[] = [
  { days: [0, 1, 2, 3, 4, 5, 6], opens: "06:00", closes: "12:00", label: "Morning" },
  { days: [0, 1, 2, 3, 4, 5, 6], opens: "16:00", closes: "21:00", label: "Evening" },
];
const snap = (over: Partial<SnapshotIn>): SnapshotIn => ({
  gateId: null,
  zoneName: null,
  asOf: new Date(NOW.getTime() - 5 * 60_000),
  level: "MODERATE",
  levelClass: "OBSERVED",
  waitMin: 25,
  waitMax: 40,
  waitClass: "OBSERVED",
  sourceTypes: ["STAFF_MANUAL"],
  ...over,
});
const exp = (
  date: string,
  hour: number,
  p50: number,
  dataClass: ExpectedIn["dataClass"] = "FORECAST",
): ExpectedIn => ({
  date,
  hour,
  p50,
  lo: p50 * 0.6,
  hi: p50 * 1.4,
  dataClass,
  festival: null,
});
const base = (over: Partial<OutlookInput> = {}): OutlookInput => ({
  now: NOW,
  today: "2026-12-09",
  hourNow: 11,
  minuteNow: 20,
  timings,
  snapshots: [],
  freshnessMinutes: 30,
  thresholds: T,
  forecast: [],
  forecastUpdatedAt: null,
  forecastStale: false,
  pattern: [],
  patternClass: null,
  patternUpdatedAt: null,
  patternWeeks: null,
  actualToday: [],
  festivalsByDate: new Map(),
  demo: false,
  ...over,
});

describe("crowd outlook: reading for now", () => {
  it("prefers a fresh whole-temple report, labelled with who made it", () => {
    const now = selectNow(
      base({ snapshots: [snap({}), snap({ gateId: "g1", zoneName: "Gate 1", level: "VERY_HIGH" })] }),
      null,
    );
    expect(now).toMatchObject({
      level: "MODERATE",
      source: "STAFF_REPORTED",
      freshness: "FRESH",
      ageMinutes: 5,
      zone: null,
    });
    expect(now.wait).toEqual({ min: 25, max: 40 });
  });

  it("without a whole-temple report, takes the most crowded fresh gate", () => {
    const now = selectNow(
      base({
        snapshots: [
          snap({ gateId: "g1", zoneName: "North gate", level: "LOW" }),
          snap({ gateId: "g2", zoneName: "South gate", level: "HIGH", sourceTypes: ["COUNTER_DEVICE"] }),
        ],
      }),
      null,
    );
    expect(now).toMatchObject({ level: "HIGH", zone: "South gate", source: "OBSERVED" });
  });

  it("never passes off a forecast, an old report or simulated data as a live reading", () => {
    const stale = snap({ asOf: new Date(NOW.getTime() - 90 * 60_000) });
    const fromForecast = selectNow(base({ snapshots: [stale] }), exp("2026-12-09", 11, 50));
    expect(fromForecast).toMatchObject({
      level: "MODERATE",
      source: "FORECAST",
      freshness: "NONE",
      asOf: null,
    });
    expect(fromForecast.wait).toEqual({ min: 30, max: 70 });
    const old = selectNow(base({ snapshots: [stale] }), null);
    expect(old).toMatchObject({ source: "STAFF_REPORTED", freshness: "STALE", ageMinutes: 90 });
    const sim = selectNow(
      base({
        snapshots: [snap({ levelClass: "SIMULATED", waitClass: "SIMULATED", sourceTypes: ["SIMULATOR"] })],
      }),
      null,
    );
    expect(sim.source).toBe("SIMULATED");
    expect(sourceOf("ESTIMATED", ["STAFF_MANUAL"])).toBe("ESTIMATED");
  });

  it("says unknown when there is nothing, and invents no numbers", () => {
    const now = selectNow(base(), null);
    expect(now).toEqual({
      level: "UNKNOWN",
      wait: null,
      source: "UNAVAILABLE",
      dataClass: null,
      asOf: null,
      ageMinutes: null,
      freshness: "NONE",
      zone: null,
    });
    const o = buildOutlook(base());
    expect(o.today.every((h) => h.level === "UNKNOWN" && h.waitMinutes === null)).toBe(true);
    expect(o.days.every((d) => d.level === "UNKNOWN")).toBe(true);
    expect(o.bestWindow).toBeNull();
    expect(o.basis.kind).toBe("NONE");
  });

  it("derives the level from the waiting time with the temple's own thresholds", () => {
    const now = selectNow(base({ snapshots: [snap({ level: null, waitMin: 100, waitMax: 140 })] }), null);
    expect(now.level).toBe("VERY_HIGH");
    expect(
      selectNow(
        base({
          thresholds: { moderate: 200, high: 300, veryHigh: 400 },
          snapshots: [snap({ level: null, waitMin: 100, waitMax: 140 })],
        }),
        null,
      ).level,
    ).toBe("LOW");
  });
});

describe("crowd outlook: hours, closures and windows", () => {
  it("uses the temple's timings in IST, including the midday closure", () => {
    expect([...openHours(timings, 3)!].sort((a, b) => a - b)).toEqual([
      6, 7, 8, 9, 10, 11, 16, 17, 18, 19, 20,
    ]);
    expect(openState(timings, 3, 11 * 60 + 20)).toEqual({ open: true, opensAt: null });
    expect(openState(timings, 3, 13 * 60)).toEqual({ open: false, opensAt: "16:00" });
    expect(openState(timings, 3, 21 * 60 + 30)).toEqual({ open: false, opensAt: null });
    expect(openState([], 3, 600)).toBeNull();
  });

  it("marks reported past hours as actual and the rest as expected, open hours only", () => {
    const forecast = [6, 7, 8, 9, 10, 11, 13, 16, 17, 18, 19, 20].map((h) => exp("2026-12-09", h, h * 4));
    const o = buildOutlook(
      base({
        forecast,
        actualToday: [{ hour: 9, wait: 80, level: null, dataClass: "OBSERVED" }],
        forecastUpdatedAt: NOW,
      }),
    );
    expect(o.today.map((h) => h.hour)).not.toContain(13);
    expect(o.today.find((h) => h.hour === 9)).toMatchObject({
      kind: "ACTUAL",
      level: "HIGH",
      waitMinutes: 80,
      past: true,
    });
    expect(o.today.find((h) => h.hour === 8)).toMatchObject({ kind: "EXPECTED", past: true });
    expect(o.today.find((h) => h.hour === 16)).toMatchObject({
      kind: "EXPECTED",
      past: false,
      level: "HIGH",
    });
    expect(o.basis).toMatchObject({ kind: "FORECAST", dataClass: "FORECAST" });
  });

  it("finds the calmest window ahead and joins two calm hours", () => {
    expect(
      calmestWindow("2026-12-09", [
        { hour: 14, level: "LOW", waitMinutes: 10 },
        { hour: 15, level: "LOW", waitMinutes: 12 },
        { hour: 16, level: "HIGH", waitMinutes: 70 },
      ]),
    ).toEqual({ date: "2026-12-09", from: "14:00", to: "16:00", level: "LOW" });
    expect(calmestWindow("2026-12-09", [{ hour: 23, level: "MODERATE", waitMinutes: 30 }])?.to).toBe("24:00");
    expect(calmestWindow("2026-12-09", [{ hour: 10, level: "UNKNOWN", waitMinutes: null }])).toBeNull();
  });

  it("late in the day, recommends tomorrow's calmest window", () => {
    const o = buildOutlook(
      base({
        hourNow: 21,
        minuteNow: 30,
        now: new Date("2026-12-09T16:00:00Z"),
        forecast: [exp("2026-12-10", 6, 50), exp("2026-12-10", 7, 10), exp("2026-12-10", 17, 90)],
      }),
    );
    expect(o.bestWindow).toMatchObject({ date: "2026-12-10", from: "07:00", level: "LOW" });
    expect(o.advice).toBe("CLOSED_TODAY");
  });

  it("gives one simple piece of advice", () => {
    const later = { date: "2026-12-09", from: "16:00", to: "18:00", level: "LOW" as const };
    expect(adviceFor("LOW", { open: true, opensAt: null }, null, later, "2026-12-09", 11)).toBe("GOOD_TIME");
    expect(adviceFor("HIGH", { open: true, opensAt: null }, null, later, "2026-12-09", 11)).toBe("GO_LATER");
    expect(adviceFor("VERY_HIGH", null, null, null, "2026-12-09", 11)).toBe("LONG_WAIT");
    expect(adviceFor("MODERATE", null, null, { ...later, level: "MODERATE" }, "2026-12-09", 11)).toBe(
      "EXPECT_WAIT",
    );
    expect(adviceFor("LOW", { open: false, opensAt: "16:00" }, null, later, "2026-12-09", 13)).toBe(
      "CLOSED_NOW",
    );
    expect(adviceFor("UNKNOWN", null, null, later, "2026-12-09", 11)).toBe("UNKNOWN");
    expect(adviceFor("LOW", null, new Set(), null, "2026-12-09", 11)).toBe("CLOSED_TODAY");
  });

  it("builds seven days from the forecast, the pattern where the forecast ends, and closed days", () => {
    const closedSundays: TimingRow[] = [
      { days: [1, 2, 3, 4, 5, 6], opens: "06:00", closes: "20:00", label: "Open" },
    ];
    const o = buildOutlook(
      base({
        timings: closedSundays,
        forecast: [exp("2026-12-09", 8, 20), exp("2026-12-09", 18, 130)],
        pattern: [
          { weekday: 4, hour: 9, p50: 70, p90: 100 },
          { weekday: 4, hour: 14, p50: 10, p90: 20 },
        ],
        patternClass: "HISTORICAL",
        patternWeeks: 8,
      }),
    );
    expect(o.days).toHaveLength(7);
    expect(o.days[0]).toMatchObject({
      date: "2026-12-09",
      level: "VERY_HIGH",
      peakHour: 18,
      calmHour: 8,
      dataClass: "FORECAST",
    });
    expect(o.days[1]).toMatchObject({
      date: "2026-12-10",
      level: "HIGH",
      peakHour: 9,
      dataClass: "HISTORICAL",
    });
    expect(o.days.find((d) => d.weekday === 0)).toMatchObject({ closed: true, level: "UNKNOWN" });
  });

  it("keeps simulated demo data labelled all the way through", () => {
    const o = buildOutlook(
      base({
        demo: true,
        forecast: [exp("2026-12-09", 11, 20, "SIMULATED"), exp("2026-12-09", 17, 20, "SIMULATED")],
      }),
    );
    expect(o.now.source).toBe("SIMULATED");
    expect(o.basis.dataClass).toBe("SIMULATED");
    expect(o.today.filter((h) => h.waitMinutes !== null).every((h) => h.dataClass === "SIMULATED")).toBe(
      true,
    );
    expect(o.demo).toBe(true);
  });

  it("rounds ranges to 5 minutes and never to an empty range", () => {
    expect(roundRange(12.4, 31)).toEqual({ min: 10, max: 35 });
    expect(roundRange(0, 0)).toEqual({ min: 0, max: 5 });
  });
  it("never lets a short-queue level hide a long reported wait", () => {
    const n = selectNow(
      base({ snapshots: [snap({ level: "LOW", levelClass: "ESTIMATED", waitMin: 240, waitMax: 240 })] }),
      null,
    );
    expect(n.level).toBe("VERY_HIGH");
  });
});
