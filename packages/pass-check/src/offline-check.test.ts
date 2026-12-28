import type { OfflinePack } from "@mds/contracts";
import { describe, expect, it } from "vitest";
import {
  offlineBlock,
  mergeProblems,
  retryAdmission,
  checkOffline,
  type QueuedAdmission,
} from "./offline-check.js";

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

describe("temporary offline handover", () => {
  const fresh = { ...pack(), generatedAt: new Date(AT).toISOString() };
  const id = fresh.templeId;
  const ref = "ABCDEFGH12";
  it("requires fresh matching list and checks again before writing", () => {
    expect(offlineBlock(fresh, [], [], id, ref, 2, AT)).toBeNull();
    for (const time of [AT + 1800000, AT - 61000])
      expect(offlineBlock(fresh, [], [], id, ref, 1, time)).toBe("scanner.refresh");
    expect(offlineBlock(fresh, [], [], "other", ref, 1, AT)).toBe("scanner.refresh");
    expect(offlineBlock(fresh, [q(1)], [], id, ref, 2, AT)).toBe("scanner.refresh");
  });
  it("caps pending people per temple, not just scans", () => {
    const other = { ...q(9), ref: "OTHER" };
    expect(offlineBlock(fresh, [other], [], id, ref, 2, AT)).toBe("scanner.limit");
    expect(offlineBlock(fresh, [other], [], id, ref, 1, AT)).toBeNull();
    expect(offlineBlock(fresh, [{ ...other, templeId: "other" }], [], id, ref, 2, AT)).toBeNull();
  });
  it("blocks unresolved refusals and deduplicates a replay", () => {
    const issue = { ...q(1), result: "ALREADY_USED" as const, message: "" };
    expect(offlineBlock(fresh, [], [issue], id, ref, 1, AT)).toBe("scanner.reviewFirst");
    expect(mergeProblems([issue], [issue])).toEqual([issue]);
  });
  it("preserves requests on transient failures", () => {
    for (const n of [401, 403, 408, 425, 429, 503]) expect(retryAdmission(n)).toBe(true);
    expect(retryAdmission(409)).toBe(false);
  });
});
