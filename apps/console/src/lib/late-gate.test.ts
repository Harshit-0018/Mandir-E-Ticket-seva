import { describe, expect, it } from "vitest";
import { needsTomorrow } from "./late-gate";

describe("offline list", () => {
  it("adds tomorrow's bookings from 22:00 IST, when the first gates of the next day open", () => {
    expect(needsTomorrow(Date.parse("2026-12-15T16:29:00Z"))).toBe(false); // 21:59 IST
    expect(needsTomorrow(Date.parse("2026-12-15T16:30:00Z"))).toBe(true); // 22:00 IST
    expect(needsTomorrow(Date.parse("2026-12-15T18:29:00Z"))).toBe(true); // 23:59 IST
    expect(needsTomorrow(Date.parse("2026-12-15T18:30:00Z"))).toBe(false); // 00:00 IST
  });
});
