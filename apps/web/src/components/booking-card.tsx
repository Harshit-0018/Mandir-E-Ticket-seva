"use client";

import type { Booking } from "@mds/contracts";
import { INTL_LOCALE, type Locale, type MessageKey, type Translator } from "@mds/i18n";
import { Badge } from "@mds/ui-web";
import { formatTime } from "@/lib/format";
import { useT } from "@/lib/i18n-client";

const dateFmts = new Map<Locale, Intl.DateTimeFormat>();
function dateFmt(locale: Locale): Intl.DateTimeFormat {
  let f = dateFmts.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    dateFmts.set(locale, f);
  }
  return f;
}

export function bookingWhen(t: Translator, locale: Locale, b: Pick<Booking, "slot">): string {
  return t("book.when", {
    date: dateFmt(locale).format(new Date(`${b.slot.localDate}T00:00:00Z`)),
    start: formatTime(b.slot.localStart),
    end: formatTime(b.slot.localEnd === "24:00" ? "00:00" : b.slot.localEnd),
  });
}

export function BookingStatusBadge({ status }: { status: Booking["status"] }) {
  const t = useT();
  return (
    <Badge tone={status === "CONFIRMED" ? "success" : "neutral"}>
      {t(`bookings.status.${status}` as MessageKey)}
    </Badge>
  );
}

export function peopleLabel(t: Translator, n: number): string {
  return n === 1 ? t("bookings.person") : t("bookings.people", { count: n });
}

/** "2 d 3 h", "1 h 20 min" or "45 min" until a moment; null once it has passed. */
export function untilText(t: Translator, iso: string, now: number): string | null {
  const mins = Math.floor((new Date(iso).getTime() - now) / 60_000);
  if (mins < 0) return null;
  if (mins >= 24 * 60)
    return t("bookings.dur.days", { days: Math.floor(mins / 1440), hours: Math.floor((mins % 1440) / 60) });
  if (mins >= 60) return t("bookings.dur.hours", { hours: Math.floor(mins / 60), minutes: mins % 60 });
  return t("bookings.dur.minutes", { minutes: mins });
}

const dayParts = new Map<Locale, Intl.DateTimeFormat>();
/** Big calendar block for a ticket: weekday, day number, month (in the page's language). */
export function DateBlock({ localDate, locale }: { localDate: string; locale: Locale }) {
  let f = dayParts.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    dayParts.set(locale, f);
  }
  const parts = Object.fromEntries(
    f.formatToParts(new Date(`${localDate}T00:00:00Z`)).map((p) => [p.type, p.value]),
  );
  return (
    <span
      aria-hidden="true"
      className="flex w-20 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border border-border bg-surface-muted py-3 text-text"
    >
      <span className="text-xs font-semibold tracking-wide text-primary uppercase">{parts.month}</span>
      <span className="font-serif text-4xl leading-none">{parts.day}</span>
      <span className="text-xs text-text-muted">{parts.weekday}</span>
    </span>
  );
}
