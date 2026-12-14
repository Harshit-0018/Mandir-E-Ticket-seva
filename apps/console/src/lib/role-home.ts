import { type TempleRole, templeRoleAllows } from "@mds/contracts";

/** The page a temple role starts on: operations for staff, the scanner for gate-only roles, content for editors. */
export function roleHome(role: TempleRole, templeId: string): string {
  const base = `/temples/${templeId}`;
  if (templeRoleAllows(role, "bookings.pause") || role === "viewer") return `${base}/today`;
  if (templeRoleAllows(role, "checkin.perform")) return `${base}/scan`;
  if (templeRoleAllows(role, "content.edit")) return `${base}/content`;
  return `${base}/today`;
}

/** Which permission each temple page needs (the menu and the page check use the same list). */
const PAGE_PERMISSION: Record<string, Parameters<typeof templeRoleAllows>[1]> = {
  today: "crowd.read",
  scan: "checkin.perform",
  crowd: "crowd.read",
  bookings: "bookings.read",
  schedule: "schedule.read",
  announcements: "announcements.manage",
  content: "content.edit",
  members: "members.read",
  reports: "reports.read",
  audit: "audit.read",
};
/** Gate staff work from the scanner; the booking list and schedule are office pages. */
const OFFICE_ONLY = new Set(["bookings", "schedule"]);

export function pageAllowed(role: TempleRole, segment: string): boolean {
  const permission = PAGE_PERMISSION[segment];
  if (!permission) return true;
  if (OFFICE_ONLY.has(segment) && role === "gate_staff") return false;
  return templeRoleAllows(role, permission);
}
