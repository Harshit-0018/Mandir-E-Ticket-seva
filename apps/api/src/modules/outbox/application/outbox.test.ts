import { describe, expect, it } from "vitest";
import { backoffMs, MAX_ATTEMPTS } from "./outbox.js";

describe("outbox backoff", () => {
  it("doubles from 5 seconds and caps at one hour", () => {
    expect(backoffMs(1)).toBe(5_000);
    expect(backoffMs(2)).toBe(10_000);
    expect(backoffMs(5)).toBe(80_000);
    expect(backoffMs(30)).toBe(3_600_000);
  });

  it("gives up after a bounded number of attempts", () => {
    expect(MAX_ATTEMPTS).toBeGreaterThanOrEqual(5);
  });
});
