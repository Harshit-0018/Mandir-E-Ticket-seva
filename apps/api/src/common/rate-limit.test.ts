import { describe, expect, it } from "vitest";
import { windowKey } from "./rate-limit.js";

describe("rate limit windows", () => {
  it("separates reads from writes and changes every minute", () => {
    const t = Date.UTC(2026, 11, 3, 10, 0, 30);
    expect(windowKey("203.0.113.9", "r", t)).not.toBe(windowKey("203.0.113.9", "w", t));
    expect(windowKey("203.0.113.9", "r", t)).toBe(windowKey("203.0.113.9", "r", t + 29_000));
    expect(windowKey("203.0.113.9", "r", t)).not.toBe(windowKey("203.0.113.9", "r", t + 31_000));
    expect(windowKey("203.0.113.9", "r", t)).not.toBe(windowKey("198.51.100.1", "r", t));
  });
});
