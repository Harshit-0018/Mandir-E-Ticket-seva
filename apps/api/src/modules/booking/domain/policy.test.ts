import { describe, expect, it } from "vitest";
import { cancelDeadline, checkHold, generateBookingRef, type HoldContext, requestHash } from "./policy.js";

const now = new Date("2026-12-01T00:00:00Z");
const ok: HoldContext = {
  templeStatus: "ACTIVE",
  bookingMode: "DEMO",
  typeStatus: "ACTIVE",
  slotStatus: "OPEN",
  startsAt: new Date("2026-12-02T00:30:00Z"),
  localDate: "2026-12-02",
  maxGroupSize: 4,
  lastBookableDate: "2026-12-30",
  pax: 2,
  now,
};

describe("booking policy", () => {
  it("allows a valid hold", () => expect(checkHold(ok)).toBeNull());
  it.each([
    [{ templeStatus: "DRAFT" }, "NOT_FOUND"],
    [{ typeStatus: "INACTIVE" }, "NOT_FOUND"],
    [{ bookingMode: "EXTERNAL_OFFICIAL" }, "BOOKING_MODE_NOT_SUPPORTED"],
    [{ slotStatus: "CLOSED" }, "SLOT_NOT_OPEN"],
    [{ startsAt: now }, "SLOT_NOT_OPEN"],
    [{ localDate: "2026-12-31" }, "BOOKING_WINDOW_CLOSED"],
    [{ pax: 5 }, "GROUP_TOO_LARGE"],
  ] as const)("rejects %o with %s", (over, code) => {
    expect(checkHold({ ...ok, ...over })?.code).toBe(code);
  });

  it("generates unambiguous 10-character references", () => {
    const ref = generateBookingRef();
    expect(ref).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
    expect(generateBookingRef(Buffer.alloc(10, 31))).toBe("ZZZZZZZZZZ");
    expect(new Set(Array.from({ length: 1000 }, () => generateBookingRef())).size).toBe(1000);
  });

  it("hashes requests independently of key order", () => {
    expect(requestHash({ a: 1, b: [1, { c: 2, d: 3 }] })).toBe(requestHash({ b: [1, { d: 3, c: 2 }], a: 1 }));
    expect(requestHash({ a: 1 })).not.toBe(requestHash({ a: 2 }));
  });

  it("computes the cancellation deadline", () => {
    expect(cancelDeadline(new Date("2026-12-02T00:30:00Z"), 120).toISOString()).toBe(
      "2026-12-01T22:30:00.000Z",
    );
  });
});
