import { describe, expect, it } from "vitest";
import { forecastDue } from "./ops-timers.js";

const at = (iso: string) => new Date(iso);

describe("forecast trigger", () => {
  const now = at("2026-12-16T04:00:00Z");
  it("asks when the last forecast is over an hour old or missing", () => {
    expect(forecastDue(at("2026-12-16T02:50:00Z"), null, now)).toBe(true);
    expect(forecastDue(null, null, now)).toBe(true);
  });
  it("does not ask when the forecast is fresh", () => {
    expect(forecastDue(at("2026-12-16T03:20:00Z"), null, now)).toBe(false);
  });
  it("does not ask twice within 50 minutes, so a slow run is not started again", () => {
    expect(forecastDue(at("2026-12-15T08:00:00Z"), at("2026-12-16T03:30:00Z"), now)).toBe(false);
    expect(forecastDue(at("2026-12-15T08:00:00Z"), at("2026-12-16T03:00:00Z"), now)).toBe(true);
  });
});
