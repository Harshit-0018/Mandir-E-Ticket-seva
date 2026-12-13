import type { SupportedLocale } from "@mds/contracts";

const IST_OFFSET_MS = 330 * 60_000;

/** Calendar date (YYYY-MM-DD) and weekday (0 = Sunday) in India, `offsetDays` after `now`. */
export function istDay(now: Date, offsetDays = 0): { date: string; weekday: number } {
  const d = new Date(now.getTime() + IST_OFFSET_MS + offsetDays * 86_400_000);
  return { date: d.toISOString().slice(0, 10), weekday: d.getUTCDay() };
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** "29 October 2027 (Friday)" / "29 अक्तूबर 2027 (शुक्रवार)": spelled out, easy to read aloud. */
export function longDate(iso: string, locale: SupportedLocale): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const tag = locale === "hi" ? "hi-IN" : locale === "ta" ? "ta-IN" : locale === "te" ? "te-IN" : "en-IN";
  const date = new Intl.DateTimeFormat(tag, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
  const day = new Intl.DateTimeFormat(tag, { weekday: "long", timeZone: "UTC" }).format(d);
  return `${date} (${day})`;
}

/** 24-hour "HH:MM" to a friendly 12-hour time: "4:30 am" / "सुबह 4:30". */
export function friendlyTime(hhmm: string, locale: SupportedLocale): string {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const clock = `${h12}:${String(m).padStart(2, "0")}`;
  if (locale === "hi") {
    const part = h < 4 ? "रात" : h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात";
    return `${part} ${clock}`;
  }
  if (locale === "ta") {
    const part = h < 4 ? "இரவு" : h < 12 ? "காலை" : h < 16 ? "மதியம்" : h < 20 ? "மாலை" : "இரவு";
    return `${part} ${clock}`;
  }
  if (locale === "te") {
    const part = h < 4 ? "రాత్రి" : h < 12 ? "ఉదయం" : h < 16 ? "మధ్యాహ్నం" : h < 20 ? "సాయంత్రం" : "రాత్రి";
    return `${part} ${clock}`;
  }
  return `${clock} ${h < 12 ? "am" : "pm"}`;
}

/** An hour of the day (0–23) as a friendly time. */
export function friendlyHour(hour: number, locale: SupportedLocale): string {
  return friendlyTime(`${String(hour).padStart(2, "0")}:00`, locale);
}

/** Joins a list in the reply's language: "a, b and c" / "a, b और c". */
export function joinList(items: string[], locale: SupportedLocale): string {
  if (items.length <= 1) return items.join("");
  const and = locale === "hi" ? " और " : locale === "ta" ? " மற்றும் " : locale === "te" ? " మరియు " : " and ";
  return `${items.slice(0, -1).join(", ")}${and}${items.at(-1)}`;
}
