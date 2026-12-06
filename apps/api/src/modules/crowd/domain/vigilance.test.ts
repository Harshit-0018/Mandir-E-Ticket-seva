import { DEFAULT_ALERT_WAIT_MINUTES, higherVigilance, vigilanceForWait } from "@mds/contracts";
import { describe, expect, it } from "vitest";
import { zoneVigilance } from "./vigilance.js";

const T = DEFAULT_ALERT_WAIT_MINUTES; // 45 / 90 / 150

describe("vigilance scale", () => {
  it("maps waiting minutes to Green / Yellow / Orange / Red at the thresholds", () => {
    expect(vigilanceForWait(0, T)).toBe("GREEN");
    expect(vigilanceForWait(44.9, T)).toBe("GREEN");
    expect(vigilanceForWait(45, T)).toBe("YELLOW");
    expect(vigilanceForWait(90, T)).toBe("ORANGE");
    expect(vigilanceForWait(150, T)).toBe("RED");
    expect(vigilanceForWait(600, T)).toBe("RED");
  });
  it("orders the colours", () => {
    expect(higherVigilance("YELLOW", "ORANGE")).toBe("ORANGE");
    expect(higherVigilance("RED", "GREEN")).toBe("RED");
  });
});

describe("zoneVigilance", () => {
  const fresh = <V>(value: V) => ({ value, stale: false });
  it("takes the higher of level and waiting time", () => {
    expect(zoneVigilance({ level: fresh("MODERATE"), wait: fresh({ min: 100, max: 120 }) }, T)).toBe(
      "ORANGE",
    );
    expect(zoneVigilance({ level: fresh("VERY_HIGH"), wait: fresh({ min: 5, max: 10 }) }, T)).toBe("RED");
  });
  it("uses the middle of the waiting range", () => {
    expect(zoneVigilance({ level: null, wait: fresh({ min: 30, max: 60 }) }, T)).toBe("YELLOW");
    expect(zoneVigilance({ level: null, wait: fresh({ min: 30, max: 50 }) }, T)).toBe("GREEN");
  });
  it("ignores stale values and returns null when nothing is fresh", () => {
    expect(
      zoneVigilance({ level: { value: "VERY_HIGH", stale: true }, wait: fresh({ min: 0, max: 10 }) }, T),
    ).toBe("GREEN");
    expect(zoneVigilance({ level: { value: "HIGH", stale: true }, wait: null }, T)).toBeNull();
  });
});
