/** The website build has no phone reminders (see reminders.ts). */
import type { Booking } from "@mds/contracts";

export function remindersSupported(): boolean {
  return false;
}
export async function remindersOn(): Promise<boolean> {
  return false;
}
export async function clearReminders(_ref?: string): Promise<void> {}
export async function setRemindersOn(_on: boolean): Promise<void> {}
export async function syncReminders(
  _bookings: readonly Booking[],
  _t: unknown,
  _opts?: { complete?: boolean; ask?: boolean },
): Promise<boolean> {
  return true;
}
