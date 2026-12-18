import { describe, it, expect } from "vitest";
import { AskNaradBody } from "@mds/contracts";
import { preferences, prompts, weekdayOffset } from "./companion.js";
import { findTemples, findTemple, understand } from "./understand.js";

describe("Narad trip conversation", () => {
  it("does not treat crowd and booking questions as additional temples", () => {
    const names = new Map([
      ["pune", "Demo Ganesh Mandir Pune"],
      ["c", "East Crowd Mandir"],
      ["b", "West Booking Mandir"],
    ]);
    for (const q of ["is ganesh crowded now", "ganesh crowd", "ganesh booking"]) {
      expect(findTemples(q, names)).toEqual(["pune"]);
      expect(findTemple(q, names)).toBe("pune");
    }
    expect(findTemple("how do I book darshan", names)).toBeNull();
  });
  it("recognises family plans and constrained edits without counting a date as a group", () => {
    expect(preferences("Mummy papa ke sath Kaashi jana hai next Monday", false)).toEqual({ pace: "relaxed" });
    expect(preferences("4, aur evening tak free hona hai", true)).toEqual({ party: 4, end: "18:00" });
    expect(preferences("start at 7:30 am finish by 5 pm", true)).toEqual({ start: "07:30", end: "17:00" });
    expect(preferences("10 March for 3 days", true)).toEqual({});
    expect(preferences("४ लोग", true)).toEqual({ party: 4 });
    expect(preferences("bheed kam ho", true)).toEqual({ pace: "calm" });
  });
  it("separates a rest stop from a request for amenities", () => {
    expect(understand("Add rest breaks", "en").intents).not.toContain("FACILITIES");
    expect(understand("Is there a rest area?", "en").intents).toContain("FACILITIES");
    expect(understand("I need extra rest and water", "en").intents).toContain("FACILITIES");
    expect(preferences("10 January", true)).toEqual({});
  });
  it("resolves the next weekday and common spellings", () => {
    const u = understand("Kaashi next Monday", "en");
    expect(u.normalized).toBe("kashi next monday");
    expect(weekdayOffset(u, "2026-12-17")).toBe(4);
    expect(weekdayOffset(u, "2026-12-21")).toBe(7);
    expect(understand("Tirupathi timngs", "en").intents).toContain("TIMINGS");
  });
  it("understands its own follow-up buttons in every language", () => {
    for (const p of Object.values(prompts))
      for (const pace of ["early", "relaxed", "calm"] as const)
        expect(preferences(p[pace], true)).toEqual({ pace });
  });
  it("accepts only bounded trip state, with no transcript", () => {
    const body = {
      question: "4",
      trip: { from: "2027-01-02", temples: ["kashi"], start: "06:00", end: "18:00", party: 4, pace: "early" },
    };
    expect(AskNaradBody.safeParse(body).success).toBe(true);
    for (const patch of [{ party: 21 }, { history: ["hello"] }, { from: "2027-02-30" }, { start: "25:00" }])
      expect(AskNaradBody.safeParse({ ...body, trip: { ...body.trip, ...patch } }).success).toBe(false);
  });
});
