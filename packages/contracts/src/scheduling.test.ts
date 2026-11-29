import { describe, expect, it } from "vitest";
import {
  CreateTemplatesBody,
  remainingBucket,
  ScheduleExceptionInput,
  toMinutes,
  fromMinutes,
} from "./scheduling.js";

describe("scheduling contracts", () => {
  it("validates weekly windows", () => {
    const ok = {
      weekdays: [1, 2],
      startTime: "06:00",
      endTime: "08:00",
      slotMinutes: 30,
      capacity: 50,
      validFrom: "2026-12-01",
    };
    expect(CreateTemplatesBody.safeParse(ok).success).toBe(true);
    expect(CreateTemplatesBody.safeParse({ ...ok, endTime: "05:00" }).success).toBe(false);
    expect(CreateTemplatesBody.safeParse({ ...ok, endTime: "06:20" }).success).toBe(false); // shorter than one slot
    expect(CreateTemplatesBody.safeParse({ ...ok, weekdays: [1, 1] }).success).toBe(false);
    expect(CreateTemplatesBody.safeParse({ ...ok, validTo: "2026-11-30" }).success).toBe(false);
    expect(CreateTemplatesBody.safeParse({ ...ok, endTime: "24:00" }).success).toBe(true);
  });

  it("requires the right payload for each exception kind", () => {
    const base = { date: "2026-12-10", reason: "Festival" };
    expect(ScheduleExceptionInput.safeParse({ ...base, kind: "CLOSED" }).success).toBe(true);
    expect(ScheduleExceptionInput.safeParse({ ...base, kind: "CAPACITY" }).success).toBe(false);
    expect(ScheduleExceptionInput.safeParse({ ...base, kind: "CLOSED", capacityPercent: 50 }).success).toBe(
      false,
    );
    const w = (startTime: string, endTime: string) => ({ startTime, endTime, slotMinutes: 30, capacity: 10 });
    expect(
      ScheduleExceptionInput.safeParse({
        ...base,
        kind: "CUSTOM",
        windows: [w("06:00", "08:00"), w("09:00", "10:00")],
      }).success,
    ).toBe(true);
    expect(
      ScheduleExceptionInput.safeParse({
        ...base,
        kind: "CUSTOM",
        windows: [w("06:00", "08:00"), w("07:30", "10:00")],
      }).success,
    ).toBe(false);
  });

  it("buckets remaining capacity without exposing counts", () => {
    expect(remainingBucket(100, 0)).toBe("MANY");
    expect(remainingBucket(100, 80)).toBe("FEW");
    expect(remainingBucket(100, 100)).toBe("NONE");
    expect(remainingBucket(1000, 960)).toBe("FEW"); // 40 left: at most 50
    expect(remainingBucket(1000, 900)).toBe("MANY");
    expect(toMinutes("07:30")).toBe(450);
    expect(fromMinutes(1440)).toBe("24:00");
  });
});
