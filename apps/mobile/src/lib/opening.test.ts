import { describe, expect, it } from "vitest";
import { openingState } from "./opening";

// 2026-12-14 is a Monday. Times below are Indian time (UTC+5:30).
const at = (hhmm: string, date = "2026-12-14") => Date.parse(`${date}T${hhmm}:00+05:30`);
const rows = [
  { days: [0, 1, 2, 3, 4, 5, 6], opens: "05:00", closes: "12:00", label: "Morning" },
  { days: [0, 1, 2, 3, 4, 5, 6], opens: "16:00", closes: "21:00", label: "Evening" },
];

describe("openingState", () => {
  it("is open during a session and gives its closing time", () => {
    expect(openingState(rows, at("07:30"))).toEqual({ open: true, closes: "12:00" });
  });
  it("is closed between sessions and opens later today", () => {
    expect(openingState(rows, at("13:00"))).toEqual({ open: false, opens: "16:00", inDays: 0, day: 1 });
  });
  it("opens tomorrow after the last session", () => {
    expect(openingState(rows, at("22:00"))).toEqual({ open: false, opens: "05:00", inDays: 1, day: 2 });
  });
  it("joins back-to-back sessions", () => {
    const joined = [
      { days: [1], opens: "05:00", closes: "12:00", label: "a" },
      { days: [1], opens: "12:00", closes: "18:00", label: "b" },
    ];
    expect(openingState(joined, at("10:00"))).toEqual({ open: true, closes: "18:00" });
  });
  it("skips days the temple is closed", () => {
    const weekend = [{ days: [6], opens: "08:00", closes: "10:00", label: "Sat" }];
    expect(openingState(weekend, at("09:00"))).toEqual({ open: false, opens: "08:00", inDays: 5, day: 6 });
  });
  it("is null without timings", () => {
    expect(openingState([], at("09:00"))).toBeNull();
  });
});
