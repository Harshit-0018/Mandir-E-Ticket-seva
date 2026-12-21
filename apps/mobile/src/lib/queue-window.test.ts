import { expect, it } from "vitest";
import { callWindow } from "./queue-window";
it("uses the server clock and closes queue codes at the deadline", () => {
  const now = "2026-12-21T04:00:00Z";
  expect(callWindow(now, "2026-12-21T04:00:05Z")).toBe(5000);
  for (const end of [null, now, "invalid", "2026-12-21T03:59:59Z"]) expect(callWindow(now, end)).toBe(0);
});
