import type { Booking } from "@mds/contracts";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { formatTime } from "./format";
import { store } from "./storage";

/**
 * Darshan reminders: notifications scheduled on this phone (nothing is sent through our server) a day
 * before and two hours before each confirmed booking. Identifiers are `darshan-<ref>-<when>`.
 */
const PREFIX = "darshan-";
const OFF_KEY = "reminders.off";
const CHANNEL = "reminders";
const BEFORE = [
  { key: "1d", ms: 24 * 3600 * 1000 },
  { key: "2h", ms: 2 * 3600 * 1000 },
] as const;

type Translate = (
  key: "reminder.dayTitle" | "reminder.soonTitle" | "reminder.body" | "reminder.demo" | "account.reminders",
  vars?: Record<string, string>,
) => string;

export function remindersSupported(): boolean {
  return Platform.OS !== "web";
}

export async function remindersOn(): Promise<boolean> {
  return !(await store.getJson<boolean>(OFF_KEY));
}

async function ours(): Promise<Notifications.NotificationRequest[]> {
  return (await Notifications.getAllScheduledNotificationsAsync()).filter((n) =>
    n.identifier.startsWith(PREFIX),
  );
}

/** Removes every darshan reminder, or only those for one booking. */
export async function clearReminders(ref?: string): Promise<void> {
  if (!remindersSupported()) return;
  for (const n of await ours())
    if (!ref || n.identifier.startsWith(`${PREFIX}${ref}-`))
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
}

export async function setRemindersOn(on: boolean): Promise<void> {
  await store.setJson(OFF_KEY, !on);
  if (!on) await clearReminders();
}

/** Asks for notification permission if it has not been answered yet. False when notifications are off. */
async function allowed(t: Translate, ask: boolean): Promise<boolean> {
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: t("account.reminders"),
      importance: Notifications.AndroidImportance.HIGH,
    });
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!ask || !now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Makes the phone's reminders match these upcoming bookings: confirmed ones get (or keep) theirs, any other
 * booking's are removed. With `complete`, reminders for bookings not in the list are removed too.
 * Returns false when notifications are not allowed.
 */
export async function syncReminders(
  bookings: readonly Booking[],
  t: Translate,
  { complete = false, ask = true }: { complete?: boolean; ask?: boolean } = {},
): Promise<boolean> {
  if (!remindersSupported() || !(await remindersOn())) return true;
  const confirmed = bookings.filter(
    (b) => b.status === "CONFIRMED" && Date.parse(b.slot.startsAt) > Date.now(),
  );
  const keep = new Set(confirmed.map((b) => b.ref));
  for (const b of bookings) if (!keep.has(b.ref)) await clearReminders(b.ref);
  if (complete)
    for (const n of await ours()) {
      const ref = n.identifier.slice(PREFIX.length).split("-")[0] ?? "";
      if (!keep.has(ref)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  if (confirmed.length === 0) return true;
  if (!(await allowed(t, ask))) return false;
  for (const b of confirmed) {
    const starts = Date.parse(b.slot.startsAt);
    const demo = b.slot.temple.bookingMode === "DEMO";
    const body = t("reminder.body", {
      temple: b.slot.temple.name,
      type: b.slot.darshanType.name,
      time: formatTime(b.slot.localStart),
    });
    for (const w of BEFORE) {
      const at = starts - w.ms;
      const id = `${PREFIX}${b.ref}-${w.key}`;
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
      if (at <= Date.now() + 60_000) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: t(w.key === "1d" ? "reminder.dayTitle" : "reminder.soonTitle"),
          body: demo ? `${t("reminder.demo")} ${body}` : body,
          data: { path: `/bookings/${b.ref}` },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(at),
          channelId: CHANNEL,
        },
      });
    }
  }
  return true;
}
/** Device-only demo alert while the queue is open. Never register or contact a push provider. */
export async function allowQueueAlert(t: Translate) {
  return remindersSupported() && (await remindersOn()) && (await allowed(t, true));
}
export async function queueAlert(title: string, body: string) {
  if (!remindersSupported() || !(await remindersOn())) return;
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
}
