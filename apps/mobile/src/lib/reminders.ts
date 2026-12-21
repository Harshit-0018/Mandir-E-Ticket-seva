import type { Booking, Festival, CircleState } from "@mds/contracts";
import type { Translator } from "@mds/i18n";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { store } from "./storage";
import {
  visitAlarms,
  festivalAlarms,
  changes,
  preferences,
  visitPrefix,
  festivalPrefix,
  type Alarm,
  type Preferences,
} from "./alert-plan";
const OFF_KEY = "reminders.off",
  PREF_KEY = "reminders.preferences",
  CHANNEL = "reminders";
type Translate = Translator;
export function remindersSupported() {
  return Platform.OS !== "web";
}
export async function remindersOn() {
  return !(await store.getJson<boolean>(OFF_KEY, { strict: true }));
}
export async function readPreferences() {
  return preferences(await store.getJson<Preferences>(PREF_KEY, { strict: true }));
}
export async function permissionGranted() {
  const status = await Notifications.getPermissionsAsync();
  if (!status.granted) return false;
  if (Platform.OS === "android") {
    const channel = await Notifications.getNotificationChannelAsync(CHANNEL);
    if (channel?.importance === Notifications.AndroidImportance.NONE) return false;
  }
  return true;
}

let tail = Promise.resolve();
let signedIn = false;
// A response started before cancellation or sign-out must not restore old alarms.
let revision = 0;
export function reminderRevision() {
  return revision;
}
function serial<T>(job: () => Promise<T>) {
  const next = tail.then(job);
  tail = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}
export function reminderSession(active: boolean) {
  signedIn = active;
  if (!active) {
    void clearReminders().catch(() => undefined);
    void serial(() => store.setJson("circle.reminders", false)).catch(() => undefined);
  }
}
const circleAlarm = (id: string) => id.startsWith("family-visit-");
const owned = (id: string) => id.startsWith(visitPrefix) || id.startsWith(festivalPrefix);
async function reconcile(wanted: Alarm[], include: (id: string) => boolean) {
  const current = await Notifications.getAllScheduledNotificationsAsync();
  const diff = changes(current, wanted, include);
  for (const id of diff.remove) await Notifications.cancelScheduledNotificationAsync(id);
  for (const alarm of diff.add) {
    if (!signedIn || alarm.at <= Date.now() + 60000) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: alarm.identifier,
      content: { title: alarm.title, body: alarm.body, data: { path: alarm.path, at: alarm.at } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(alarm.at),
        channelId: CHANNEL,
      },
    });
  }
}
export function clearReminders(ref?: string) {
  revision++;
  return serial(() =>
    reconcile([], (id) => (ref ? id.startsWith(visitPrefix + ref + "-") : owned(id) || circleAlarm(id))),
  );
}
export function clearFestivals() {
  return serial(() => reconcile([], (id) => id.startsWith(festivalPrefix)));
}

/** Asks for notification permission if it has not been answered yet. False when notifications are off. */
async function allowed(t: Translate, ask: boolean): Promise<boolean> {
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: t("account.reminders"),
      importance: Notifications.AndroidImportance.HIGH,
    });
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return permissionGranted();
  if (!ask || !now.canAskAgain) return false;
  await Notifications.requestPermissionsAsync();
  return permissionGranted();
}

export function syncReminders(
  bookings: readonly Booking[],
  t: Translator,
  { complete = false, version = revision }: { complete?: boolean; version?: number } = {},
) {
  return serial(async () => {
    if (!signedIn || version !== revision) return false;
    const on = (await remindersOn()) && (await allowed(t, false));
    const wanted = on ? visitAlarms(bookings, await readPreferences(), Date.now(), t) : [];
    await reconcile(
      wanted,
      (id) =>
        id.startsWith(visitPrefix) &&
        (complete || bookings.some((b) => id.startsWith(visitPrefix + b.ref + "-"))),
    );
    return on;
  });
}
export function syncFestivals(events: Festival[], t: Translator) {
  return serial(async () => {
    if (!signedIn) return;
    const on = (await remindersOn()) && (await readPreferences()).festivals && (await allowed(t, false));
    await reconcile(on ? festivalAlarms(events, Date.now(), t) : [], (id) => id.startsWith(festivalPrefix));
  });
}
export async function saveAlerts(
  on: boolean,
  prefs: Preferences,
  bookings: Booking[],
  events: Festival[],
  t: Translator,
  version = revision,
) {
  if (on && !(await allowed(t, true))) return false;
  return serial(async () => {
    if (!signedIn || version !== revision) throw Error("stale reminders");
    await store.setJson(PREF_KEY, prefs);
    await store.setJson(OFF_KEY, !on);
    const now = Date.now();
    const wanted = on
      ? [...visitAlarms(bookings, prefs, now, t), ...(prefs.festivals ? festivalAlarms(events, now, t) : [])]
      : [];
    await reconcile(wanted, (id) => owned(id) || (!on && circleAlarm(id)));
    if (!on) await store.setJson("circle.reminders", false);
    return true;
  });
}
export async function scheduledIds() {
  await tail;
  return (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter(owned);
}
/** Device-only demo alert while the queue is open. Never register or contact a push provider. */
export async function allowQueueAlert(t: Translate) {
  return remindersSupported() && (await remindersOn()) && (await allowed(t, true));
}
export async function queueAlert(title: string, body: string) {
  if (!remindersSupported() || !(await remindersOn())) return;
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
}

export async function wantsCircle() {
  return (await store.getJson<boolean>("circle.reminders", { strict: true })) === true;
}
// Only an explicit switch may prompt. Use a neutral message and one alarm per start time.
export function syncCircle(group: CircleState, t: Translator, version: number, choice?: boolean) {
  return serial(async () => {
    if (!signedIn || version !== revision) return false;
    const requested = choice ?? (await wantsCircle());
    if (!requested && choice === undefined) return false;
    const enabled = !!group && requested && (await remindersOn()) && (await allowed(t, choice === true));
    if (!signedIn || version !== revision) return false;
    const starts = new Set<number>();
    if (enabled && group)
      for (const member of group.members) {
        if (!member.me && member.visit) starts.add(Date.parse(member.visit.starts));
      }
    const wanted = [...starts].map((start) => ({
      identifier: "family-visit-" + start,
      at: start - 1800000,
      title: t("app.name"),
      body: t("alerts.check"),
      path: "/circle",
    }));
    await reconcile(wanted, circleAlarm);
    await store.setJson("circle.reminders", enabled);
    return enabled;
  });
}
