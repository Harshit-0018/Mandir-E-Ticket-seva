import { describe, expect, it } from "vitest";
import { CrowdSettings, RecordObservationBody, ZoneCrowd } from "./crowd.js";
import { AnnouncementInput, CreatePauseBody } from "./operations.js";
import { TEMPLE_ROLE_PERMISSIONS } from "./permissions.js";

describe("crowd contracts", () => {
  it("bounds observation values per metric", () => {
    expect(RecordObservationBody.safeParse({ metric: "DENSITY_LEVEL", value: 4 }).success).toBe(true);
    expect(RecordObservationBody.safeParse({ metric: "DENSITY_LEVEL", value: 5 }).success).toBe(false);
    expect(RecordObservationBody.safeParse({ metric: "QUEUE_LENGTH", value: -1 }).success).toBe(false);
    expect(RecordObservationBody.safeParse({ metric: "WAIT_MINUTES", value: 1.5 }).success).toBe(false);
    expect(RecordObservationBody.parse({ metric: "WAIT_MINUTES", value: 20 }).gateId).toBeNull();
  });

  it("requires increasing level thresholds", () => {
    const base = { nominalThroughputPerMinute: 10, freshnessMinutes: 30 };
    expect(
      CrowdSettings.safeParse({ ...base, levelThresholds: { moderate: 1, high: 2, veryHigh: 3 } }).success,
    ).toBe(true);
    expect(
      CrowdSettings.safeParse({ ...base, levelThresholds: { moderate: 3, high: 2, veryHigh: 4 } }).success,
    ).toBe(false);
    expect(CrowdSettings.safeParse({ ...base, levelThresholds: null }).success).toBe(true);
  });

  it("never lets a non-observed crowd value omit its confidence", () => {
    const v = {
      value: "HIGH",
      dataClass: "ESTIMATED",
      asOf: "2026-12-07T04:00:00Z",
      sourceIds: ["s"],
      stale: false,
    };
    expect(
      ZoneCrowd.safeParse({ gateId: null, name: null, level: v, wait: null, vigilance: null }).success,
    ).toBe(false);
    expect(
      ZoneCrowd.safeParse({
        gateId: null,
        name: null,
        level: { ...v, confidence: 0.7 },
        wait: null,
        vigilance: null,
      }).success,
    ).toBe(true);
    expect(
      ZoneCrowd.safeParse({
        gateId: null,
        name: null,
        level: { ...v, dataClass: "OBSERVED" },
        wait: null,
        vigilance: "ORANGE",
      }).success,
    ).toBe(true);
  });

  it("validates pauses and announcements", () => {
    expect(CreatePauseBody.safeParse({ reason: "ok" }).success).toBe(false);
    expect(
      CreatePauseBody.safeParse({
        reason: "Festival",
        startsAt: "2026-12-07T05:00:00Z",
        endsAt: "2026-12-07T04:00:00Z",
      }).success,
    ).toBe(false);
    expect(AnnouncementInput.parse({ title: "Gate", body: "Closed now" })).toMatchObject({
      severity: "INFO",
      publish: false,
    });
  });

  it("gives crowd and operations permissions to the right roles", () => {
    expect(TEMPLE_ROLE_PERMISSIONS.viewer).toContain("crowd.read");
    expect(TEMPLE_ROLE_PERMISSIONS.viewer).not.toContain("crowd.record");
    expect(TEMPLE_ROLE_PERMISSIONS.gate_staff).toContain("crowd.record");
    expect(TEMPLE_ROLE_PERMISSIONS.ops_officer).toContain("bookings.pause");
    expect(TEMPLE_ROLE_PERMISSIONS.ops_officer).not.toContain("announcements.manage");
    expect(TEMPLE_ROLE_PERMISSIONS.temple_manager).toContain("announcements.manage");
    expect(TEMPLE_ROLE_PERMISSIONS.content_editor).not.toContain("crowd.read");
  });
});
