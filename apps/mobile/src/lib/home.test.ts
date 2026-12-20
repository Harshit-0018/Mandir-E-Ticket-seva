import { describe, expect, it } from "vitest";
import { nextVisit } from "./home";
const visit = {
  status: "CONFIRMED",
  pax: 3,
  admitted: 0,
  slot: { startsAt: "2026-12-20T09:00:00+05:30", endsAt: "2026-12-20T10:00:00+05:30" },
} as const;
const now = Date.parse("2026-12-20T04:00:00Z");
describe("Home visit shortcut", () => {
  it("omits completed, cancelled, absent and expired visits", () => {
    expect(
      nextVisit(
        [
          { ...visit, status: "CANCELLED_BY_USER" },
          { ...visit, status: "CANCELLED_BY_TEMPLE" },
          { ...visit, status: "NO_SHOW" },
          { ...visit, admitted: 3 },
        ],
        now,
      ),
    ).toBeNull();
    expect(nextVisit([visit], Date.parse(visit.slot.endsAt))).toBeNull();
    expect(nextVisit([], now)).toBeNull();
  });
  it("keeps a partially admitted family first and preserves the source order", () => {
    const later = { ...visit, slot: { startsAt: "2026-12-21T12:00:00Z", endsAt: "2026-12-21T13:00:00Z" } };
    const family = { ...visit, admitted: 1 };
    const list = [later, family];
    expect(nextVisit(list, now)).toBe(family);
    expect(list[0]).toBe(later);
    expect(nextVisit(list, Date.parse(visit.slot.endsAt))).toBe(later);
  });
});
