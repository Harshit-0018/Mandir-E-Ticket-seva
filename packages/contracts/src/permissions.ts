import { z } from "zod";
import { type PlatformRole, TempleRole } from "./domain-enums.js";

/**
 * Permissions are granted to roles in code (ADR-012). Guards check permissions, never role names,
 * so roles can be reshaped without touching endpoints. Shared with clients so the console can hide
 * actions the user cannot perform (the API still enforces every check).
 */
export const TemplePermission = z.enum([
  "temple.read",
  "temple.settings.manage",
  "members.read",
  "members.manage",
  "audit.read",
  "content.edit",
  "schedule.read",
  "schedule.manage",
  "bookings.read",
  "checkin.perform",
  "crowd.read",
  "crowd.record",
  "bookings.pause",
  "announcements.manage",
  "reports.read",
]);
export type TemplePermission = z.infer<typeof TemplePermission>;

export const PlatformPermission = z.enum([
  "platform.temples.read",
  "platform.temples.manage",
  "platform.users.manage",
  "platform.audit.read",
  "platform.content.edit",
  "platform.content.review",
  "platform.system.read",
  /** Send failed outgoing messages again (platform admins only). */
  "platform.system.manage",
  "platform.temples.authorise",
  "platform.requests.manage",
]);
export type PlatformPermission = z.infer<typeof PlatformPermission>;

const ALL_TEMPLE = TemplePermission.options;

export const TEMPLE_ROLE_PERMISSIONS: Readonly<Record<TempleRole, readonly TemplePermission[]>> = {
  temple_admin: ALL_TEMPLE,
  temple_manager: [
    "temple.read",
    "members.read",
    "audit.read",
    "content.edit",
    "schedule.read",
    "schedule.manage",
    "bookings.read",
    "checkin.perform",
    "crowd.read",
    "crowd.record",
    "bookings.pause",
    "announcements.manage",
    "reports.read",
  ],
  ops_officer: [
    "temple.read",
    "schedule.read",
    "bookings.read",
    "checkin.perform",
    "crowd.read",
    "crowd.record",
    "bookings.pause",
    "reports.read",
  ],
  gate_staff: [
    "temple.read",
    "schedule.read",
    "bookings.read",
    "checkin.perform",
    "crowd.read",
    "crowd.record",
  ],
  content_editor: ["temple.read", "content.edit"],
  viewer: ["temple.read", "schedule.read", "crowd.read", "reports.read"],
};

export const PLATFORM_ROLE_PERMISSIONS: Readonly<Record<PlatformRole, readonly PlatformPermission[]>> = {
  platform_admin: PlatformPermission.options,
  content_reviewer: ["platform.temples.read", "platform.content.edit", "platform.content.review"],
  support_agent: [
    "platform.temples.read",
    "platform.audit.read",
    "platform.system.read",
    "platform.requests.manage",
  ],
};

export function templeRoleAllows(role: TempleRole, permission: TemplePermission): boolean {
  return TEMPLE_ROLE_PERMISSIONS[role].includes(permission);
}

export function platformRolesAllow(roles: readonly PlatformRole[], permission: PlatformPermission): boolean {
  return roles.some((r) => PLATFORM_ROLE_PERMISSIONS[r].includes(permission));
}

/** Roles a temple admin may assign. Only platform admins create the first temple admin. */
export const ASSIGNABLE_TEMPLE_ROLES = TempleRole.options;
