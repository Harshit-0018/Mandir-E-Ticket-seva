import { describe, expect, it } from "vitest";
import { pageAllowed, roleHome } from "./role-home";

describe("console pages by role", () => {
  it("gate staff get only the gate pages", () => {
    for (const p of ["today", "scan", "crowd"]) expect(pageAllowed("gate_staff", p), p).toBe(true);
    for (const p of ["bookings", "schedule", "announcements", "content", "members", "reports", "audit"])
      expect(pageAllowed("gate_staff", p), p).toBe(false);
  });
  it("content editors get only content", () => {
    expect(pageAllowed("content_editor", "content")).toBe(true);
    for (const p of ["scan", "bookings", "members", "audit"])
      expect(pageAllowed("content_editor", p), p).toBe(false);
  });
  it("temple administrators get every temple page", () => {
    for (const p of [
      "today",
      "scan",
      "crowd",
      "bookings",
      "schedule",
      "announcements",
      "content",
      "members",
      "reports",
      "audit",
    ])
      expect(pageAllowed("temple_admin", p), p).toBe(true);
  });
  it("every role starts on a page it may open", () => {
    for (const role of [
      "temple_admin",
      "temple_manager",
      "ops_officer",
      "gate_staff",
      "content_editor",
      "viewer",
    ] as const) {
      const segment = roleHome(role, "t").split("/")[3]!;
      expect(pageAllowed(role, segment), role).toBe(true);
    }
  });
});
