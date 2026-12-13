import { type TempleRole, templeRoleAllows } from "@mds/contracts";

/** The page a temple role starts on: operations for staff, the scanner for gate-only roles, content for editors. */
export function roleHome(role: TempleRole, templeId: string): string {
  const base = `/temples/${templeId}`;
  if (templeRoleAllows(role, "bookings.pause") || role === "viewer") return `${base}/today`;
  if (templeRoleAllows(role, "checkin.perform")) return `${base}/scan`;
  if (templeRoleAllows(role, "content.edit")) return `${base}/content`;
  return `${base}/today`;
}
