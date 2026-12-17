import { describe, expect, it } from "vitest";
import { TripPlanQuery, type CalmerHours } from "@mds/contracts";
import { fits, preferences, suggest, visitWindow } from "./visit.js";
import { schedule } from "./route.js";

const base = { temples: "demo-temple", from: "2027-01-12" };
const prefs = preferences(TripPlanQuery.parse({ ...base, pace: "relaxed" }))!;
const openings = [
  { opens: "07:30", closes: "11:00", label: "Morning" },
  { opens: "16:00", closes: "20:00", label: "Evening" },
];
const calm: CalmerHours = {
  basis: "PATTERN",
  dataClass: "SIMULATED",
  asOf: "2026-12-16T00:00:00Z",
  hours: [{ hour: 9, lo: 5, hi: 10 }],
};
describe("smart visit suggestions", () => {
  it("preserves legacy plans and rejects malformed preferences", () => {
    expect(preferences(TripPlanQuery.parse(base))).toBeNull();
    for (const fields of [
      { start: "18:00", end: "17:59" },
      { start: "24:00" },
      { party: "21" },
      { party: "0" },
      { pace: "fast" },
    ])
      expect(TripPlanQuery.safeParse({ ...base, ...fields }).success).toBe(false);
  });
  it("reserves the next leg, rest and visit before ranking hours", () => {
    const window = visitWindow(prefs, 360, 30, 90, 1);
    expect(window.earliest).toBe(390);
    expect(window.latest).toBe(600);
    expect(fits(window, openings, 450)).toBe(true);
    expect(fits(window, openings, 601)).toBe(false);
    expect(suggest(window, openings, calm, [])).toMatchObject({
      arrive: "09:00",
      depart: "08:30",
      leaveBy: "12:00",
      basis: "CROWD",
    });
    expect(suggest({ ...window, early: true }, openings, calm, []).arrive).toBe("07:30");
  });
  it("never invents opening hours or fills a midday closure", () => {
    const window = visitWindow(prefs, 660, 0, 0, 0);
    expect(fits(window, openings, 660)).toBe(false);
    expect(suggest(window, [], calm, [])).toMatchObject({ basis: "UNKNOWN", arrive: null });
    expect(suggest(window, openings, { ...calm, hours: [] }, [])).toMatchObject({
      basis: "NO_FIT",
      arrive: null,
    });
  });
  it("splits a six-hour day when a rest break is requested", () => {
    const points = ["a", "b"].map((slug) => ({ slug, lat: 12, lng: 80 }));
    expect(schedule(points, base.from, () => true, 6, 3).daysNeeded).toBe(1);
    expect(schedule(points, base.from, () => true, 6.5, 3.5).daysNeeded).toBe(2);
  });
});
