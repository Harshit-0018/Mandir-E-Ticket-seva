import { describe, it, expect } from "vitest";
import { validRoute, yatraDay, nextVisit } from "./yatra.js";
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
