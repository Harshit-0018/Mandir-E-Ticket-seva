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
