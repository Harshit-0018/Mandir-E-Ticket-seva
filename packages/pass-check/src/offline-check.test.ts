import type { OfflinePack } from "@mds/contracts";
import { describe, expect, it } from "vitest";
import { checkOffline, type QueuedAdmission } from "./offline-check.js";

const booking = (over: Partial<OfflinePack["bookings"][number]> = {}) => ({
  ref: "ABCDEFGH12",
  status: "CONFIRMED",
  pax: 3,
  admitted: 1,
  darshanTypeName: "General Darshan",
  localStart: "06:00",
  localEnd: "06:30",
  opensAt: "2026-12-07T00:00:00.000Z",
  closesAt: "2026-12-07T02:00:00.000Z",
  demo: true,
  ...over,
});
const pack = (b = booking()): OfflinePack => ({
  templeId: "11111111-1111-4111-8111-111111111111",
  date: "2026-12-07",
  generatedAt: "2026-12-06T18:00:00.000Z",
  keys: [],
  bookings: [b],
});
const AT = Date.parse("2026-12-07T00:40:00Z");
const q = (admit: number): QueuedAdmission => ({
  key: `k-${admit}`,
  templeId: pack().templeId,
  code: "ABCDEFGH12",
  ref: "ABCDEFGH12",
  admit,
  at: "2026-12-07T00:35:00Z",
});

describe("offline gate check", () => {
  it("admits by typed reference within the gate window, counting this phone's queued admissions", () => {
    expect(checkOffline("abcdefgh12", pack(), [], AT)).toMatchObject({ result: "VALID", remaining: 2 });
    expect(checkOffline("ABCDEFGH12", pack(), [q(1)], AT)).toMatchObject({ result: "VALID", remaining: 1 });
    expect(checkOffline("ABCDEFGH12", pack(), [q(2)], AT)).toMatchObject({
      result: "ALREADY_USED",
      remaining: 0,
    });
  });

  it("refuses cancelled, unknown, early, late and forged codes", () => {
    expect(checkOffline("ABCDEFGH12", pack(booking({ status: "CANCELLED_BY_USER" })), [], AT).result).toBe(
      "CANCELLED",
    );
    expect(checkOffline("ZZZZZZZZ99", pack(), [], AT).result).toBe("NOT_FOUND");
    expect(checkOffline("ABCDEFGH12", pack(), [], Date.parse("2026-12-06T23:00:00Z")).result).toBe(
      "TOO_EARLY",
    );
    expect(checkOffline("ABCDEFGH12", pack(), [], Date.parse("2026-12-07T03:00:00Z")).result).toBe(
      "TOO_LATE",
    );
    expect(checkOffline("v4.public.forged.e30", pack(), [], AT).result).toBe("INVALID");
    expect(checkOffline("hello", pack(), [], AT).result).toBe("INVALID");
  });
});
