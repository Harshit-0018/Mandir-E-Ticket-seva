import { expect, it } from "vitest";
import { discover, readSaved } from "./discovery";

const base = {
  city: "Pune",
  stateCode: "MH",
  bookingMode: "INFO_ONLY",
  deities: ["Shiva"],
  slug: "first",
} as const;
const places = [
  { ...base, deities: ["Shiva"] },
  { ...base, slug: "both", deities: ["Shiva"] },
  { ...base, slug: "city", deities: ["Ganesh"] },
  { ...base, slug: "deity", deities: ["Shiva"], city: "Nashik" },
  { ...base, slug: "unrelated", city: "Mumbai", deities: ["Ganesh"] },
  { ...base, slug: "sample", bookingMode: "DEMO" as const, deities: ["Ganesh"] },
];
it("restores only valid unique catalogue slugs", () => {
  expect(readSaved(null)).toEqual([]);
  expect(readSaved(["shiva", "shiva", 3, "a/b", "", null, "x".repeat(121), "abc-123"])).toEqual([
    "shiva",
    "abc-123",
  ]);
});
it("ranks shared city and deity ahead of a single match and omits saved and unrelated temples", () => {
  const { ideas, favourites } = discover(places, ["first", "removed"], []);
  expect(favourites.map((x) => x.slug)).toEqual(["first"]);
  expect(ideas.map((x) => x.place.slug)).toEqual(["both", "city", "deity"]);
  expect(ideas[0]).toMatchObject({ city: true, deity: "Shiva" });
});
it("keeps demo favourites out of personalisation", () => {
  expect(discover(places, ["sample"], []).ideas).toEqual([]);
  expect(discover(places, [], []).ideas).toEqual([]);
});
