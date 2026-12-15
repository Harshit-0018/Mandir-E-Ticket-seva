import type { TempleBooking } from "@mds/contracts";

/**
 * The console booking list (ADR-057): the day's bookings come from the API in one response (at most 1000);
 * filtering, sorting, paging and the CSV export happen here, so they are plain functions with tests.
 */
export const BOOKINGS_PAGE_SIZE = 25;

export type StatusGroup = "confirmed" | "cancelled" | "noShow";
export type BookingFilter = {
  status: "all" | StatusGroup;
  /** Matches the booking reference (case-insensitive). */
  search: string;
  /** Darshan type name, or "" for any. */
  darshan: string;
  /** "HH:MM–HH:MM", or "" for any. */
  slot: string;
};
export type SortKey = "slot" | "darshan" | "people" | "booked";

export function statusGroup(status: TempleBooking["status"]): StatusGroup {
  if (status === "CONFIRMED") return "confirmed";
  if (status === "NO_SHOW") return "noShow";
  return "cancelled";
}

export function summarise(items: TempleBooking[]) {
  const by = (g: StatusGroup) => items.filter((b) => statusGroup(b.status) === g);
  const confirmed = by("confirmed");
  return {
    total: items.length,
    confirmed: confirmed.length,
    cancelled: by("cancelled").length,
    noShow: by("noShow").length,
    /** People on confirmed bookings: those still expected or already in. */
    people: confirmed.reduce((n, b) => n + b.pax, 0),
    entered: items.reduce((n, b) => n + b.admitted, 0),
  };
}

export function filterBookings(items: TempleBooking[], f: BookingFilter): TempleBooking[] {
  const q = f.search.trim().toUpperCase();
  return items.filter(
    (b) =>
      (f.status === "all" || statusGroup(b.status) === f.status) &&
      (!q || b.ref.toUpperCase().includes(q)) &&
      (!f.darshan || b.darshanTypeName === f.darshan) &&
      (!f.slot || `${b.localStart}–${b.localEnd}` === f.slot),
  );
}

export function sortBookings(items: TempleBooking[], key: SortKey, dir: 1 | -1): TempleBooking[] {
  const val = (b: TempleBooking): string | number =>
    key === "slot"
      ? b.localStart
      : key === "darshan"
        ? b.darshanTypeName
        : key === "people"
          ? b.pax
          : b.createdAt;
  return [...items].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    const c = x < y ? -1 : x > y ? 1 : a.createdAt.localeCompare(b.createdAt);
    return c * dir;
  });
}

/** Byte-order mark so Excel opens the file as UTF-8. */
const BOM = "\uFEFF";

/** A spreadsheet cell: quoted, and never read as a formula by Excel or Sheets. */
function cell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * CSV of the bookings as filtered. Counts and references only: no devotee names, which staff can see on
 * screen but do not need to carry out of the console.
 */
export function bookingsCsv(
  date: string,
  items: TempleBooking[],
  statusLabel: (s: TempleBooking["status"]) => string,
) {
  const head = [
    "Date",
    "Slot",
    "Reference",
    "Darshan",
    "People",
    "Entered",
    "Paid (INR)",
    "Status",
    "Booked at",
  ];
  const rows = items.map((b) => [
    date,
    `${b.localStart}-${b.localEnd}`,
    b.ref,
    b.darshanTypeName,
    b.pax,
    b.admitted,
    (b.amountPaise / 100).toFixed(2),
    statusLabel(b.status),
    b.createdAt,
  ]);
  return `${BOM}${[head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}
