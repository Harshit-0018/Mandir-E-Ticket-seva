import { describe, expect, it } from "vitest";
import { greeting, viewed, validRoute, validSummary, summary } from "./journey";
describe("Journey on this device", () => {
  it("uses the local day and a neutral late greeting", () => {
    expect([4, 5, 11, 12, 16, 17, 21, 22].map(greeting)).toEqual([
      "account.greetingPlain",
      "journey.morning",
      "journey.morning",
      "journey.afternoon",
      "journey.afternoon",
      "journey.evening",
      "journey.evening",
      "account.greetingPlain",
    ]);
  });
  it("bounds and deduplicates history", () => {
    expect(viewed(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
    expect(viewed(["a", "b", "c"], "d")).toEqual(["d", "a", "b"]);
  });
  it("rejects malformed dates and empty copies", () => {
    expect(validRoute({ at: 0, days: [] })).toBeNull();
    expect(validRoute({ at: 0, days: [{ date: "yesterday", places: [] }] })).toBeNull();
    expect(validRoute({ at: 0, days: [{ date: "2026-12-20", places: [] }] })).toBeTruthy();
  });
  it("keeps the demo label without storing media or location distances", () => {
    const p = summary({
      slug: "test",
      name: "Test",
      id: "test",
      city: "Pune",
      district: "Pune",
      stateCode: "MH",
      textsLocale: "en",
      shortDescription: "Test",
      deities: [],
      image: null,
      distanceKm: 42,
      bookingMode: "DEMO",
    });
    expect(validSummary(p)).toBe(true);
    expect(p).toEqual({ slug: "test", name: "Test", city: "Pune", description: "Test", demo: true });
  });
});
