import type { TempleBooking } from "@mds/contracts";
import { describe, expect, it } from "vitest";
import { bookingsCsv, filterBookings, sortBookings, statusGroup, summarise } from "./bookings-view";

const b = (ref: string, over: Partial<TempleBooking> = {}): TempleBooking => ({
  ref,
  status: "CONFIRMED",
  pax: 2,
  admitted: 0,
  attendees: [{ displayName: "Asha", ageBand: "ADULT" }] as TempleBooking["attendees"],
  darshanTypeName: "General",
  localStart: "06:00",
  localEnd: "06:30",
  slotId: "00000000-0000-4000-8000-000000000000",
  createdAt: "2026-12-14T10:00:00.000Z",
  amountPaise: 0,
  ...over,
});

const items = [
  b("AAA1", { pax: 3, admitted: 3 }),
  b("BBB2", { status: "CANCELLED_BY_USER", localStart: "07:00", localEnd: "07:30" }),
  b("CCC3", { status: "NO_SHOW", darshanTypeName: "Special", createdAt: "2026-12-13T09:00:00.000Z" }),
  b("DDD4", { status: "CANCELLED_BY_TEMPLE", pax: 5 }),
];

describe("console booking list", () => {
  it("groups statuses", () => {
    expect(statusGroup("CONFIRMED")).toBe("confirmed");
    expect(statusGroup("CANCELLED_BY_TEMPLE")).toBe("cancelled");
    expect(statusGroup("NO_SHOW")).toBe("noShow");
  });

  it("separates total, confirmed, cancelled and not attended", () => {
    expect(summarise(items)).toEqual({
      total: 4,
      confirmed: 1,
      cancelled: 2,
      noShow: 1,
      people: 3,
      entered: 3,
    });
  });

  it("filters by status, reference, darshan and slot together", () => {
    const f = { status: "all" as const, search: "", darshan: "", slot: "" };
    expect(filterBookings(items, { ...f, status: "cancelled" }).map((x) => x.ref)).toEqual(["BBB2", "DDD4"]);
    expect(filterBookings(items, { ...f, search: "ccc" }).map((x) => x.ref)).toEqual(["CCC3"]);
    expect(filterBookings(items, { ...f, darshan: "Special" }).map((x) => x.ref)).toEqual(["CCC3"]);
    expect(filterBookings(items, { ...f, slot: "07:00–07:30" }).map((x) => x.ref)).toEqual(["BBB2"]);
    expect(filterBookings(items, { ...f, status: "confirmed", darshan: "Special" })).toEqual([]);
  });

  it("sorts both ways", () => {
    expect(sortBookings(items, "people", -1)[0]?.ref).toBe("DDD4");
    expect(sortBookings(items, "slot", -1)[0]?.ref).toBe("BBB2");
    expect(sortBookings(items, "booked", 1)[0]?.ref).toBe("CCC3");
  });

  it("exports CSV without names and without spreadsheet formulas", () => {
    const csv = bookingsCsv(
      "2026-12-14",
      [b("EEE5", { darshanTypeName: '=HYPERLINK("x")', amountPaise: 5000 })],
      () => "Confirmed",
    );
    expect(csv).not.toContain("Asha");
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"50.00"');
    expect(csv.split("\r\n")[0]).toContain('"Reference"');
  });
});
