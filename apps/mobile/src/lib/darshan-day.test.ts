import { describe, it, expect } from "vitest";
import { dayPhase } from "./darshan-day";
const visit = {
  status: "CONFIRMED",
  pax: 3,
  admitted: 0,
  slot: {
    localDate: "2026-12-21",
    startsAt: "2026-12-21T09:00:00+05:30",
    endsAt: "2026-12-21T10:00:00+05:30",
  },
} as const;
const start = Date.parse(visit.slot.startsAt);
describe("Darshan Day", () => {
  it("uses the visit date in India regardless of device time zone", () => {
    expect(dayPhase(visit, Date.parse("2026-12-20T18:29:59Z"))).toBeNull();
    expect(dayPhase(visit, Date.parse("2026-12-20T18:30:00Z"))).toBe("before");
    expect(dayPhase(visit, start - 1)).toBe("before");
    expect(dayPhase(visit, start)).toBe("during");
    expect(dayPhase(visit, Date.parse(visit.slot.endsAt))).toBeNull();
  });
  it("leaves the regular booking available after admission or cancellation", () => {
    expect(dayPhase({ ...visit, admitted: 1 }, start)).toBe("during");
    expect(dayPhase({ ...visit, admitted: 3 }, start)).toBeNull();
    for (const status of ["CANCELLED_BY_USER", "CANCELLED_BY_TEMPLE", "NO_SHOW"] as const)
      expect(dayPhase({ ...visit, status }, start)).toBeNull();
    expect(dayPhase({ ...visit, slot: { ...visit.slot, endsAt: "" } }, start)).toBeNull();
  });
});
