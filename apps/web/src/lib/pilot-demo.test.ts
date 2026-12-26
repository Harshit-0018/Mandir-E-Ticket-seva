import { expect, it } from "vitest";
import { initialShift, shift, totals } from "./pilot-demo";
it("keeps the simulated slot within capacity and respects a pause", () => {
  const six = shift(initialShift, { type: "book", size: 6 });
  const paused = shift(six, { type: "pause" });
  expect(shift(paused, { type: "book", size: 1 })).toBe(paused);
  const full = shift(six, { type: "book", size: 6 });
  for (const size of [1, 0, -1, 1.5]) expect(shift(full, { type: "book", size })).toBe(full);
  expect(totals(full).left).toBe(0);
});
it("admits only the called family once, updates the report and resets", () => {
  const s = shift(shift(initialShift, { type: "book", size: 3 }), { type: "book", size: 5 });
  expect(totals(shift(s, { type: "lanes" })).minutes).toBe(2);
  expect(shift(s, { type: "scan", index: 0 })).toBe(s);
  const called = shift(s, { type: "call" });
  expect(shift(called, { type: "scan", index: 1 })).toBe(called);
  const entered = shift(called, { type: "scan", index: 0 });
  const repeat = shift(entered, { type: "scan", index: 0 });
  expect(repeat.repeats).toBe(1);
  expect(totals(repeat)).toEqual({ entered: 3, booked: 8, left: 4, waiting: 5, minutes: 3 });
  expect(shift(repeat, { type: "reset" })).toEqual(initialShift);
});
