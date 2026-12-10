import { INTL_LOCALE, type Locale } from "./locales";

const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(locale: Locale, kind: "date" | "clock" | "short"): Intl.DateTimeFormat {
  const key = `${locale}:${kind}`;
  let f = cache.get(key);
  if (!f) {
    const base = { timeZone: "Asia/Kolkata" } as const;
    const options: Intl.DateTimeFormatOptions =
      kind === "date"
        ? { ...base, day: "numeric", month: "long", year: "numeric" }
        : kind === "clock"
          ? { ...base, hour: "numeric", minute: "2-digit", hour12: true }
          : { ...base, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true };
    f = new Intl.DateTimeFormat(INTL_LOCALE[locale], options);
    cache.set(key, f);
  }
  return f;
}

/** Formats an ISO date or datetime for Indian readers, e.g. "28 November 2026" / "28 नवंबर 2026". */
export function formatDate(iso: string, locale: Locale = "en"): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00+05:30`) : new Date(iso);
  return fmt(locale, "date").format(d);
}

/** "06:30" → "6:30 AM" (same in Hindi, where AM/PM is the usual written form). */
export function formatTime(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** An instant as an IST clock time, e.g. "6:05 pm". */
export function formatClock(iso: string, locale: Locale = "en"): string {
  return fmt(locale, "clock").format(new Date(iso));
}

/** An instant as a short IST date and time, e.g. "7 Dec, 6:05 pm". */
export function formatDateTime(iso: string, locale: Locale = "en"): string {
  return fmt(locale, "short").format(new Date(iso));
}

/** Whole minutes between an instant and now (never negative). */
export function minutesSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

/** Rupees from paise, Indian digit grouping, no decimals when whole (₹1,250 / ₹99.50). */
export function formatRupees(paise: number, locale: Locale = "en"): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat(INTL_LOCALE[locale], {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}
