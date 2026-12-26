import { describe, it, expect } from "vitest";
import {
  preparation,
  saveYatra,
  comfortPlan,
  toggleAssistance,
  toggleTask,
  itineraryFocus,
  stopNotes,
  type YatraRoute,
  validRoute,
  yatraDay,
  nextVisit,
} from "./yatra.js";
describe("My Yatra", () => {
  it("uses Indian midnight even on a device abroad", () => {
    const now = Date.parse("2026-12-31T18:30:00Z");
    expect(yatraDay("2027-01-01", now - 1)).toBe("yatra.upcoming");
    expect(yatraDay("2027-01-01", now)).toBe("yatra.today");
    expect(yatraDay("2026-12-31", now)).toBe("yatra.past");
  });
  it("reads older saved routes without links but rejects unsafe links and corrupt times", () => {
    const place = { name: "Mandir", city: "Kochi", demo: true, arrival: null };
    const route = { at: 0, days: [{ date: "2026-03-01", places: [place] }] };
    expect(validRoute(route)).toEqual(route);
    for (const change of [{ slug: "../account" }, { arrival: "25:90" }])
      expect(
        validRoute({ ...route, days: [{ date: "2026-03-01", places: [{ ...place, ...change }] }] }),
      ).toBeNull();
    expect(validRoute({ ...route, days: [{ date: "2026-02-31", places: [] }] })).toBeNull();
  });
  it("keeps partially admitted families until slot end", () => {
    const b = {
      status: "CONFIRMED",
      pax: 2,
      admitted: 1,
      slot: { startsAt: "2026-12-31T11:00Z", endsAt: "2026-12-31T12:00Z" },
    } as const;
    expect(nextVisit([b], Date.parse(b.slot.endsAt) - 1)).toBe(b);
    expect(nextVisit([b], Date.parse(b.slot.endsAt))).toBeNull();
  });
});

describe("itinerary and preparation", () => {
  const first = { name: "A", city: "Kochi", demo: true, arrival: "06:00", until: "08:00" };
  const next = { ...first, name: "B", arrival: "10:00", until: "12:00", depart: "09:00" };
  const day = { date: "2027-01-02", places: [first, next] };
  const route: YatraRoute = { at: 1, days: [day] };
  it("focuses the current window then the next stop using IST", () => {
    expect(itineraryFocus(route, Date.parse("2027-01-02T02:29:59Z"))?.place).toBe(first);
    expect(itineraryFocus(route, Date.parse("2027-01-02T02:30:00Z"))?.place).toBe(next);
    expect(itineraryFocus(route, Date.parse("2027-01-02T06:30:00Z"))).toBeNull();
  });
  it("keeps travel days distinct and does not infer missing times", () => {
    const travel = { date: "2027-01-01", places: [] };
    expect(itineraryFocus({ ...route, days: [travel, day] }, Date.parse("2026-12-31T19:00Z"))).toEqual({
      day: travel,
      place: null,
    });
    expect(stopNotes({ ...first, arrival: null })).toEqual(["yatra.confirm"]);
    expect(stopNotes({ ...first, noFit: true, unverified: true })).toEqual(["trip.smart.noFit"]);
  });
  it("tailors preparation to the saved stops", () => {
    expect(preparation(route).list).toEqual(["hours", "rules", "pass", "travel", "phone"]);
    const complex: YatraRoute = {
      at: 2,
      days: [{ ...day, extra: true, places: [{ ...first, rest: true, festival: true, groupLimit: true }] }],
    };
    expect(preparation(complex).list).toEqual([
      "revise",
      "group",
      "festival",
      "hours",
      "rules",
      "pass",
      "rest",
      "phone",
    ]);
    expect(toggleTask(complex, "travel")).toBe(complex);
  });
  it("round trips task IDs without changing visit facts or save time", () => {
    const saved = toggleTask(route, "phone");
    expect(validRoute(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(preparation(saved).selected).toEqual(["phone"]);
    expect(toggleTask(saved, "phone")).toEqual({ ...route, checked: [] });
    expect(validRoute({ ...route, days: [{ ...day, places: [{ ...first, depart: "29:45" }] }] })).toBeNull();
    expect(
      validRoute(JSON.parse('{"checked":["unknown"],"at":0,"days":[{"date":"2027-01-01","places":[]}]}')),
    ).toBeNull();
  });
});

describe("family and senior assistance", () => {
  const stop = { slug: "temple", name: "A", city: "Kochi", demo: false, arrival: "07:00" };
  const route: YatraRoute = { at: 1, party: 4, days: [{ date: "2027-02-10", places: [stop] }] };
  it("allows both options without altering the itinerary or unrelated progress", () => {
    const family = toggleAssistance(toggleTask(route, "phone"), "family");
    expect(preparation(family).list).toContain("passes");
    expect(preparation(family).list).not.toContain("pass");
    const both = toggleAssistance(toggleTask(family, "meet"), "comfort");
    expect(preparation(both).list).toEqual(expect.arrayContaining(["meet", "access", "seating"]));
    expect(toggleAssistance(both, "family").checked).toEqual(["phone"]);
    expect(both.days).toBe(route.days);
    expect(comfortPlan(both)).toEqual({ temples: "temple", party: "4", pace: "relaxed" });
  });
  it("keeps settings for revised dates but resets stale tasks and drops preferences on a different trip", () => {
    const previous = toggleTask(toggleAssistance(route, "family"), "meet");
    expect(saveYatra(previous, route).checked).toEqual(["meet"]);
    const revised = saveYatra(previous, { ...route, party: 2 });
    expect(revised.family).toBe(true);
    expect(revised.checked).toBeUndefined();
    const changed = { at: 3, days: [{ date: "2027-03-01", places: [{ ...stop, slug: "other" }] }] };
    expect(saveYatra(previous, changed)).toEqual(changed);
  });
  it("rejects malformed assistance data and avoids incomplete replans", () => {
    expect(validRoute({ ...route, party: 21 })).toBeNull();
    expect(validRoute(JSON.parse(JSON.stringify({ ...route, comfort: "yes" })))).toBeNull();
    expect(
      comfortPlan({
        at: 0,
        days: [{ date: "2027-02-10", places: [{ name: "A", city: "Kochi", demo: false, arrival: null }] }],
      }),
    ).toBeNull();
  });
});
