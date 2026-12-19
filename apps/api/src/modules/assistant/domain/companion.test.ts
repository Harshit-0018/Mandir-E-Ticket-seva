import { describe, it, expect } from "vitest";
import { AskNaradBody } from "@mds/contracts";
import { followUp, guide, shiftDays, preferences, prompts, weekdayOffset } from "./companion.js";
import { findTemples, findTemple, understand } from "./understand.js";

import { renderOpening, visitLine } from "./conversation.js";
describe("Narad trip conversation", () => {
  it.each([
    ["we are a quartet", 4],
    ["we're a trio", 3],
    ["travelling as a couple", 2],
    ["traveling as a quintet", 5],
  ] as const)("keeps an explicit group size for %s", (phrase, party) => {
    expect(preferences(phrase + " with plenty of breaks", false)).toMatchObject({ party, pace: "relaxed" });
    expect(preferences("A slower itinerary", true).pace).toBe("relaxed");
  });
  it("does not count performers as travellers", () => {
    expect(preferences("We saw a string quartet at the festival", false).party).toBeUndefined();
  });
  it.each(Object.values(guide))("routes the trip menu locally in each language", (item) => {
    expect(followUp(item.near)).toBe("near");
    expect(followUp(item.prepare)).toBe("prepare");
    expect(followUp(item.resume)).toBe("resume");
  });
  it("distinguishes relative edits from a duration or a question about a festival", () => {
    expect(shiftDays("Move it a day later")).toBe(1);
    expect(shiftDays("ek din pehle")).toBe(-1);
    expect(shiftDays("One day later than the festival?")).toBe(0);
    expect(shiftDays("1 day")).toBe(0);
    expect(followUp("Papa zyada chal nahi sakte")).toBe("mobility");
  });
  it("permits only verified place and time slots in generated advice", () => {
    const line = "For {temple}, aim to arrive at {time}.";
    expect(visitLine(line, "Kashi", "6 am", false)).toBe(" For Kashi, aim to arrive at 6 am IST.");
    expect(visitLine(line, "Kashi", null, false)).toBe("");
    expect(visitLine("For Kashi, aim to arrive at 3 am.", "Kashi", "6 am", false)).toBe("");
  });
  it.each([
    "hum chaar log hain",
    "हम चार लोग",
    "char log",
    "four people",
    "family of four",
    "we are four",
    "4 log",
    "நான்கு பேர்",
    "నాలుగు మంది",
  ])("reads group counts in %s", (q) => expect(preferences(q, false).party).toBe(4));
  it("keeps a family count separate from the date, time and ek plan", () => {
    expect(
      preferences(
        "Kashi mein mummy papa ke saath darshan karne jana hai. Hum chaar log hain aur humein aaram se bina zyada bheed ke darshan karne hain. Ek comfortable plan bana do",
        false,
      ),
    ).toEqual({ party: 4, pace: "relaxed" });
    expect(preferences("hum 10 March ko aayenge, ek plan bana do", false).party).toBeUndefined();
    expect(preferences("kal shaam 5 baje tak", true)).toEqual({ end: "17:00" });
    expect(understand("parso", "en").range.startOffset).toBe(2);
  });
  it("keeps verified facts intact and drops untrusted claims", () => {
    expect(renderOpening("Bilkul! {answer}", "test", "hinglish")).toBe("Bilkul! test");
    for (const text of [
      "Confirmed! {answer}",
      "Welcome! {answer} free entry",
      "Namaste! {answer} {answer}",
      "https://example.org",
    ])
      expect(renderOpening(text, "checked", "en")).toBe("checked");
  });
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
