import type { Booking } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Badge } from "@mds/ui-web";
import { formatTime } from "@/lib/format";
import { t } from "@/lib/i18n";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function bookingWhen(b: Booking): string {
  return t("book.when", {
    date: dateFmt.format(new Date(`${b.slot.localDate}T00:00:00Z`)),
    start: formatTime(b.slot.localStart),
    end: formatTime(b.slot.localEnd === "24:00" ? "00:00" : b.slot.localEnd),
  });
}

export function BookingStatusBadge({ status }: { status: Booking["status"] }) {
  return (
    <Badge tone={status === "CONFIRMED" ? "success" : "neutral"}>
      {t(`bookings.status.${status}` as MessageKey)}
    </Badge>
  );
}

export function peopleLabel(n: number): string {
  return n === 1 ? t("bookings.person") : t("bookings.people", { count: n });
}
