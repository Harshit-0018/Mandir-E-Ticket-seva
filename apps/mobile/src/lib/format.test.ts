import { describe, expect, it } from "vitest";
import { commonsThumb, istDate, stateName } from "./format";

describe("mobile formatting helpers", () => {
  it("asks Commons for a standard thumbnail width and keeps small originals", () => {
    const thumb =
      "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Tirumala_090615.jpg/1280px-Tirumala_090615.jpg";
    expect(commonsThumb(thumb, 400)).toContain("/500px-Tirumala_090615.jpg");
    expect(commonsThumb(thumb, 2000)).toContain("/1280px-");
    const original = "https://upload.wikimedia.org/wikipedia/commons/f/ff/Kashi_Vishwanath.jpg";
    expect(commonsThumb(original, 500)).toBe(original);
  });

  it("uses India Standard Time for calendar days", () => {
    // 20:00 UTC on 6 Dec is already 7 Dec (01:30) in India.
    expect(istDate(0, Date.parse("2026-12-06T20:00:00Z"))).toBe("2026-12-07");
    expect(istDate(1, Date.parse("2026-12-06T10:00:00Z"))).toBe("2026-12-07");
  });

  it("names states in the app's language", () => {
    expect(stateName("UP", "en")).toBe("Uttar Pradesh");
    expect(stateName("UP", "hi")).toBe("उत्तर प्रदेश");
  });
});
