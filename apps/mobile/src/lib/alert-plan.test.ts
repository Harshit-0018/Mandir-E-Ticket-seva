import { beforeEach, expect, it, vi } from "vitest";
import type { Booking, Festival, WaitlistEntry } from "@mds/contracts";
import { createTranslator } from "@mds/i18n";
import {
  visitAlarms,
  linkedFestivals,
  festivalAlarms,
  offered,
  preferences,
  type Pending,
} from "./alert-plan";
import {
  syncCircle,
  reminderRevision,
  reminderSession,
  scheduledIds,
  syncReminders,
  saveAlerts,
  clearReminders,
} from "./reminders";

const { device, cache, ask, schedule } = vi.hoisted(() => ({
  device: new Map<string, Pending>(),
  cache: new Map<string, unknown>(),
  ask: vi.fn(),
  schedule: vi.fn(),
}));
vi.mock("./storage", () => ({
  store: {
    getJson: async (k: string) => cache.get(k),
    setJson: async (k: string, v: unknown) => cache.set(k, v),
  },
}));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4, NONE: 0 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  getAllScheduledNotificationsAsync: async () => [...device.values()],
  cancelScheduledNotificationAsync: async (id: string) => device.delete(id),
  scheduleNotificationAsync: async (req: Pending) => {
    schedule(req);
    device.set(req.identifier, req);
  },
  getPermissionsAsync: async () => ({ granted: !cache.get("denied"), canAskAgain: true }),
  requestPermissionsAsync: ask,
  getNotificationChannelAsync: async () => ({ importance: 4 }),
  setNotificationChannelAsync: async () => undefined,
}));
const t = createTranslator("en");
const b = {
  ref: "DEMO123456",
  status: "CONFIRMED",
  admitted: 0,
  pax: 2,
  slot: {
    startsAt: "2099-01-02T09:00:00+05:30",
    endsAt: "2099-01-02T10:00:00+05:30",
    localStart: "09:00",
    temple: { name: "Test temple", bookingMode: "DEMO" },
    darshanType: { name: "General" },
  },
} as Booking;
const start = Date.parse(b.slot.startsAt);
const early = start - 2 * 86400000;
const f = { startsOn: "2099-01-02", endsOn: "2099-01-02", temples: [{ slug: "alpha" }] } as Festival;
beforeEach(async () => {
  await scheduledIds();
  device.clear();
  cache.clear();
  schedule.mockClear();
  ask.mockClear();
  reminderSession(true);
});
it("preserves the previous day and two-hour settings and labels demo visits", () => {
  const a = visitAlarms([b, b], preferences(), early, t);
  expect(a.map((x) => x.at)).toEqual([start - 86400000, start - 7200000]);
  expect(a[0]!.body).toContain("Demo:");
  expect(a[0]!.path).toBe("/bookings/DEMO123456");
});
it("keeps just the selected future alarms, hides details and avoids last-minute delivery", () => {
  const p = preferences({ times: ["30m", "30m"], private: true });
  const a = visitAlarms([b], p, start - 32 * 60000, t);
  expect(a).toHaveLength(1);
  expect(a[0]!.body).not.toMatch(/Test temple|General|9:00/);
  expect(visitAlarms([b], p, start - 31 * 60000, t)).toHaveLength(0);
  expect(visitAlarms([b], preferences({ times: [] }), early, t)).toHaveLength(0);
});
it("filters offers at expiry and ignores an offer once withdrawn", () => {
  const w = { status: "OFFERED", offer: { expiresAt: b.slot.startsAt } } as WaitlistEntry;
  expect(offered(w, start - 1)).toBe(true);
  expect(offered(w, start)).toBe(false);
  expect(offered({ ...w, offer: null }, early)).toBe(false);
});
it("sends one generic 6 pm IST reminder per festival date only for saved temples", () => {
  const events = linkedFestivals([f, f, { ...f, temples: [] }], ["alpha"], early);
  expect(events).toHaveLength(2);
  expect(linkedFestivals([f], ["beta"], early)).toEqual([]);
  expect(linkedFestivals([f], ["alpha"], start + 86400000)).toEqual([]);
  expect(festivalAlarms(events, early, t).map((a) => a.at)).toEqual([Date.parse("2099-01-01T12:30:00Z")]);
  expect(festivalAlarms(events, start, t)).toEqual([]);
});
it("serialises competing syncs and removes cancelled and fully admitted bookings", async () => {
  await Promise.all([syncReminders([b], t), syncReminders([b], t)]);
  expect(schedule).toHaveBeenCalledTimes(2);
  await syncReminders([{ ...b, status: "CANCELLED_BY_USER" }], t);
  expect(await scheduledIds()).toEqual([]);
  await syncReminders([{ ...b, admitted: 1 }], t);
  expect(await scheduledIds()).toHaveLength(2);
  await syncReminders([{ ...b, admitted: 2 }], t);
  expect(await scheduledIds()).toHaveLength(0);
});
it("does not ask in the background or report success after denial", async () => {
  cache.set("denied", true);
  expect(await syncReminders([b], t)).toBe(false);
  expect(ask).not.toHaveBeenCalled();
  expect(await saveAlerts(true, preferences(), [b], [], t)).toBe(false);
  expect(ask).toHaveBeenCalledTimes(1);
  expect(schedule).not.toHaveBeenCalled();
});
it("replaces stale slots and clears only the intended reminders on cancellation and sign-out", async () => {
  device.set("other", { identifier: "other", content: {} });
  device.set("darshan-DEMO123456-1d", { identifier: "darshan-DEMO123456-1d", content: {} });
  await saveAlerts(true, preferences({ times: ["30m"], festivals: true }), [b], [f], t);
  expect(await scheduledIds()).toEqual(["darshan-DEMO123456-30m", "seva-festival-2099-01-02"]);
  await clearReminders(b.ref);
  expect(await scheduledIds()).toEqual(["seva-festival-2099-01-02"]);
  reminderSession(false);
  await syncReminders([b], t);
  expect([...device.keys()]).toEqual(["other"]);
});
it("does not recreate reminders after disabling them", async () => {
  await saveAlerts(false, preferences(), [b], [f], t);
  await syncReminders([b], t);
  expect(await scheduledIds()).toHaveLength(0);
});
it("ignores a late booking response after a cancellation or a switch of account", async () => {
  const version = reminderRevision();
  await syncReminders([b], t);
  await clearReminders(b.ref);
  await syncReminders([b], t, { complete: true, version });
  expect(await scheduledIds()).toHaveLength(0);
  const beforeLogout = reminderRevision();
  reminderSession(false);
  reminderSession(true);
  await syncReminders([b], t, { complete: true, version: beforeLogout });
  expect(await scheduledIds()).toHaveLength(0);
});

it("schedules shared family visits privately once per start, removing them on exit", async () => {
  const member = {
    id: "m",
    alias: "Private",
    rest: false,
    answer: "going" as const,
    me: false,
    organiser: false,
    signal: "none" as const,
    at: null,
    suggestion: null,
    visit: {
      name: "Private temple",
      demo: true,
      pax: 1,
      queue: null,
      ahead: null,
      deadline: null,
      starts: b.slot.startsAt,
      ends: b.slot.endsAt,
    },
  };
  const circle = {
    id: "g",
    version: "v",
    members: [member, member],
    asOf: b.slot.startsAt,
    inviteUntil: null,
    meeting: "none" as const,
    plan: null,
  };
  const rev = reminderRevision();
  expect(await syncCircle(circle, t, rev)).toBe(false);
  expect(await syncCircle(circle, t, rev, true)).toBe(true);
  await syncCircle(circle, t, rev);
  expect(device.size).toBe(1);
  expect(JSON.stringify([...device.values()])).not.toContain("Private");
  expect([...device.values()][0]?.content.data).toMatchObject({ path: "/circle", at: start - 1800000 });
  await syncCircle(null, t, rev);
  expect(device.size).toBe(0);
});
