import { expect, it } from "vitest";
import { addStamp, passportDay, passportSummary, readPassport } from "./passport.js";
const now = Date.parse("2026-03-01T18:30:00Z");
const places = [
  { slug: "a", name: "A", city: "Kochi", bookingMode: "EXTERNAL_OFFICIAL" },
  { slug: "b", name: "B", city: "Pune", bookingMode: "DEMO" },
] as const;
const first = { slug: "a", date: "2026-03-01" };
it("uses the India day boundary and rejects impossible or future dates", () => {
  expect(passportDay(now - 1)).toBe(first.date);
  expect(passportDay(now)).toBe("2026-03-02");
  for (const date of ["2026-02-29", "2026-03-03"])
    expect(addStamp([], places, "a", date, now)).toBe("passport.invalid");
});
it("requires a listed non-demo temple", () => {
  for (const slug of ["b", "missing"])
    expect(addStamp([], places, slug, first.date, now)).toBe("passport.pick");
});
it("counts distinct temples separately from repeat visits", () => {
  expect(addStamp([first], places, "a", first.date, now)).toBe("passport.duplicate");
  const later = { ...first, date: passportDay(now) };
  expect(addStamp([first], places, "a", later.date, now)).toEqual([later, first]);
  expect(passportSummary(readPassport([first, later, first]))).toEqual({ visits: 2, temples: 1 });
});
it("rejects unexpected stored fields", () => {
  expect(() => readPassport([{ ...first, notes: "extra" }])).toThrow();
});
