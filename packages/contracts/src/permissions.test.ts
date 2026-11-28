import { describe, expect, it } from "vitest";
import { PlatformRole, TempleRole } from "./domain-enums.js";
import {
  PLATFORM_ROLE_PERMISSIONS,
  platformRolesAllow,
  TEMPLE_ROLE_PERMISSIONS,
  templeRoleAllows,
} from "./permissions.js";

describe("role → permission mapping", () => {
  it("defines permissions for every role", () => {
    for (const r of TempleRole.options) expect(TEMPLE_ROLE_PERMISSIONS[r].length).toBeGreaterThan(0);
    for (const r of PlatformRole.options) expect(PLATFORM_ROLE_PERMISSIONS[r].length).toBeGreaterThan(0);
  });

  it("only temple_admin can manage members and settings", () => {
    for (const r of TempleRole.options) {
      expect(templeRoleAllows(r, "members.manage")).toBe(r === "temple_admin");
      expect(templeRoleAllows(r, "temple.settings.manage")).toBe(r === "temple_admin");
    }
  });

  it("every temple role can read its temple", () => {
    for (const r of TempleRole.options) expect(templeRoleAllows(r, "temple.read")).toBe(true);
  });

  it("only platform_admin can create temples or manage users", () => {
    expect(platformRolesAllow(["platform_admin"], "platform.temples.manage")).toBe(true);
    expect(platformRolesAllow(["support_agent", "content_reviewer"], "platform.temples.manage")).toBe(false);
    expect(platformRolesAllow([], "platform.temples.read")).toBe(false);
    expect(platformRolesAllow(["support_agent"], "platform.users.manage")).toBe(false);
  });
});
