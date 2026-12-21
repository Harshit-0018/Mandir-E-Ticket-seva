import type { Booking, Festival, WaitlistEntry } from "@mds/contracts";
import type { Translator } from "@mds/i18n";
import { formatTime } from "@mds/i18n";

export const leads = [
  { key: "1d", minutes: 1440, label: "reminder.dayTitle" },
  { key: "2h", minutes: 120, label: "reminder.soonTitle" },
  { key: "30m", minutes: 30, label: "alerts.half" },
] as const;
export type Lead = (typeof leads)[number]["key"];
export type Preferences = { times: Lead[]; private: boolean; festivals: boolean };
export function preferences(value?: Partial<Preferences> | null): Preferences {
  return {
    times: Array.isArray(value?.times)
      ? leads.filter((l) => value.times?.includes(l.key)).map((l) => l.key)
      : ["1d", "2h"],
    private: value?.private === true,
    festivals: value?.festivals === true,
  };
}
export type Alarm = { identifier: string; at: number; title: string; body: string; path: string };
export const visitPrefix = "darshan-";
export const festivalPrefix = "seva-festival-";
export function eligible(b: Booking, now: number) {
  return b.status === "CONFIRMED" && b.admitted < b.pax && Date.parse(b.slot.endsAt) > now;
}
export function offered(w: WaitlistEntry, now: number) {
  return w.status === "OFFERED" && !!w.offer && Date.parse(w.offer.expiresAt) > now;
}
export function visitAlarms(bookings: readonly Booking[], prefs: Preferences, now: number, t: Translator) {
  const result = new Map<string, Alarm>();
  for (const b of bookings) {
    if (!eligible(b, now)) continue;
    const { slot } = b;
    const demo = slot.temple.bookingMode === "DEMO";
    for (const lead of leads) {
      const at = Date.parse(slot.startsAt) - lead.minutes * 60000;
      if (!prefs.times.includes(lead.key) || !(at > now + 60000)) continue;
      const identifier = visitPrefix + b.ref + "-" + lead.key;
      const body = prefs.private
        ? t("alerts.hidden")
        : t("reminder.body", {
            temple: slot.temple.name,
            type: slot.darshanType.name,
            time: formatTime(slot.localStart) + " IST",
          });
      result.set(identifier, {
        identifier,
        at,
        title: t(prefs.private ? "account.reminders" : lead.label),
        body: (demo ? t("reminder.demo") + " " : "") + body,
        path: "/bookings/" + b.ref,
      });
    }
  }
  return [...result.values()].sort((a, b) => a.at - b.at);
}

export function linkedFestivals(events: Festival[], saved: string[], now: number) {
  const selected = new Set(saved);
  const today = new Date(now + 19800000).toISOString().slice(0, 10);
  return events
    .filter((f) => f.endsOn >= today && f.temples.some((x) => selected.has(x.slug)))
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

// One calendar nudge per day. Never put a saved temple name or an unconfirmed date on the lock screen.
export function festivalAlarms(events: Festival[], now: number, t: Translator) {
  const byDate = new Map<string, Alarm>();
  for (const f of events) {
    const at = Date.parse(f.startsOn + "T18:00:00+05:30") - 86400000;
    if (!(at > now + 60000)) continue;
    byDate.set(f.startsOn, {
      identifier: festivalPrefix + f.startsOn,
      at,
      title: t("web.navFestivals"),
      body: t("alerts.check"),
      path: "/alerts",
    });
  }
  return [...byDate.values()].sort((a, b) => a.at - b.at).slice(0, 10);
}

export type Pending = {
  identifier: string;
  content: { title?: string | null; body?: string | null; data?: Record<string, unknown> | null };
};
export function changes(pending: Pending[], wanted: Alarm[], inScope: (id: string) => boolean) {
  const keep = new Map(wanted.map((a) => [a.identifier, a]));
  const remove: string[] = [];
  for (const current of pending) {
    if (!inScope(current.identifier)) continue;
    const alarm = keep.get(current.identifier),
      { data, title, body } = current.content;
    if (
      alarm &&
      alarm.at === data?.at &&
      alarm.path === data.path &&
      title === alarm.title &&
      body === alarm.body
    )
      keep.delete(current.identifier);
    else remove.push(current.identifier);
  }
  return { remove, add: [...keep.values()] };
}
