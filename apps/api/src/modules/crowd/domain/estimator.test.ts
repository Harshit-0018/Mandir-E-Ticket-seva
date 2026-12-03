import { describe, expect, it } from "vitest";
import {
  estimate,
  isStale,
  levelFromDensity,
  levelFromQueue,
  throughputFromAdmissions,
  waitUncertainty,
} from "./estimator.js";

const NOW = new Date("2026-12-07T04:00:00Z");
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000);
const real = (value: number, min = 0, sourceId = "staff") => ({
  value,
  observedAt: ago(min),
  sourceId,
  simulated: false,
});
const base = {
  now: NOW,
  freshnessMinutes: 30,
  throughputPerMinute: 20,
  throughputSource: null,
  thresholds: { moderate: 100, high: 300, veryHigh: 600 },
};

describe("crowd estimator v1", () => {
  it("estimates wait from queue length with Little's law and a range that widens with age", () => {
    const fresh = estimate({ ...base, queue: real(400) })!;
    // W = 400 / 20 = 20 min, u = 0.2 → 16..24
    expect([fresh.waitMin, fresh.waitMax]).toEqual([16, 24]);
    expect(fresh.waitClass).toBe("ESTIMATED");
    expect(fresh.waitConfidence).toBe(0.8);
    const old = estimate({ ...base, queue: real(400, 30) })!;
    // u = 0.2 + 0.3 = 0.5 → 10..30
    expect([old.waitMin, old.waitMax]).toEqual([10, 30]);
    expect(old.waitConfidence).toBe(0.5);
    expect(old.asOf).toEqual(ago(30));
  });

  it("caps the uncertainty at 0.6", () => {
    expect(waitUncertainty(1000, 30)).toBe(0.6);
  });

  it("derives a level from the temple's thresholds, and none without thresholds", () => {
    expect(estimate({ ...base, queue: real(350) })!.level).toBe("HIGH");
    expect(levelFromQueue(99, base.thresholds)).toBe("LOW");
    expect(levelFromQueue(600, base.thresholds)).toBe("VERY_HIGH");
    const noLevels = estimate({ ...base, thresholds: null, queue: real(350) })!;
    expect(noLevels.level).toBeNull();
    expect(noLevels.levelClass).toBeNull();
    expect(noLevels.waitMin).not.toBeNull();
  });

  it("prefers a fresher staff-reported wait and density as OBSERVED", () => {
    const s = estimate({ ...base, queue: real(400, 10), wait: real(45, 2), density: real(3, 1) })!;
    expect([s.waitMin, s.waitMax, s.waitClass, s.waitConfidence]).toEqual([45, 45, "OBSERVED", null]);
    expect([s.level, s.levelClass]).toEqual(["HIGH", "OBSERVED"]);
    expect(s.method).toBe("direct-observation");
    // An older reported wait loses to a newer queue length.
    const t = estimate({ ...base, queue: real(400, 1), wait: real(45, 10) })!;
    expect(t.waitClass).toBe("ESTIMATED");
  });

  it("marks every output SIMULATED when any input is simulated (taint propagation)", () => {
    const sim = { value: 400, observedAt: NOW, sourceId: "sim", simulated: true };
    const s = estimate({ ...base, queue: sim })!;
    expect(s.waitClass).toBe("SIMULATED");
    expect(s.levelClass).toBe("SIMULATED");
    // A real density with a simulated throughput source is tainted too.
    const t = estimate({
      ...base,
      queue: real(400),
      throughputSource: { sourceId: "checkins", simulated: true },
    })!;
    expect(t.waitClass).toBe("SIMULATED");
    expect(t.sourceIds.sort()).toEqual(["checkins", "staff"]);
  });

  it("returns nothing without usable inputs", () => {
    expect(estimate({ ...base })).toBeNull();
    expect(estimate({ ...base, thresholds: null, throughputPerMinute: 0, queue: real(10) })).toBeNull();
  });

  it("maps density levels and admissions throughput", () => {
    expect([1, 2, 3, 4].map(levelFromDensity)).toEqual(["LOW", "MODERATE", "HIGH", "VERY_HIGH"]);
    expect(throughputFromAdmissions(4, 15)).toBeNull();
    expect(throughputFromAdmissions(30, 15)).toBe(2);
  });

  it("flags staleness past the freshness threshold", () => {
    expect(isStale(ago(29), NOW, 30)).toBe(false);
    expect(isStale(ago(31), NOW, 30)).toBe(true);
  });
});
