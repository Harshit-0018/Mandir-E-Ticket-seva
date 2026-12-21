/** The Expo web preview supports the agenda only. */
import { preferences } from "./alert-plan";
export function remindersSupported() {
  return false;
}
export async function remindersOn() {
  return false;
}
export async function permissionGranted() {
  return false;
}
export async function readPreferences() {
  return preferences();
}
export async function clearReminders(_ref?: string) {}
export async function clearFestivals() {}
export function reminderSession(_active: boolean) {}
export async function syncReminders(..._args: unknown[]) {
  return false;
}
export async function syncFestivals(..._args: unknown[]) {}
export async function saveAlerts(..._args: unknown[]) {
  return false;
}
export async function scheduledIds(): Promise<string[]> {
  return [];
}
export async function allowQueueAlert(..._args: unknown[]) {
  return false;
}
export async function queueAlert(..._args: unknown[]) {}
export function reminderRevision() {
  return 0;
}

export async function wantsCircle() {
  return false;
}
export async function syncCircle(..._args: unknown[]) {
  return false;
}
