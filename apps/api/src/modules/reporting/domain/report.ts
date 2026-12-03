import { type DailyReportRow, REPORT_MAX_DAYS, type TempleReport } from "@mds/contracts";

/** Inclusive number of days between two ISO dates. */
export function daysInclusive(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

export function validRange(from: string, to: string): boolean {
  const n = daysInclusive(from, to);
  return n >= 1 && n <= REPORT_MAX_DAYS;
}

/** Sums daily rows; the average wait is weighted by the number of wait reports behind each day. */
export function totals(rows: (DailyReportRow & { waitReports: number })[]): TempleReport["totals"] {
  const sum = (k: keyof DailyReportRow) => rows.reduce((n, r) => n + (r[k] as number), 0);
  const waitReports = rows.reduce((n, r) => n + r.waitReports, 0);
  const waitSum = rows.reduce((n, r) => n + (r.avgReportedWaitMinutes ?? 0) * r.waitReports, 0);
  return {
    slots: sum("slots"),
    capacity: sum("capacity"),
    bookings: sum("bookings"),
    bookedPax: sum("bookedPax"),
    cancelled: sum("cancelled"),
    admitted: sum("admitted"),
    noShows: sum("noShows"),
    crowdReports: sum("crowdReports"),
    avgReportedWaitMinutes: waitReports ? round1(waitSum / waitReports) : null,
  };
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

const COLUMNS = [
  "date",
  "slots",
  "capacity",
  "bookings",
  "bookedPax",
  "cancelled",
  "admitted",
  "noShows",
  "crowdReports",
  "avgReportedWaitMinutes",
] as const;

/** RFC 4180 CSV with a header row and a totals row; crowd figures are labelled with their data class. */
export function toCsv(report: TempleReport): string {
  const header = [...COLUMNS, "crowdDataClass"].join(",");
  const cls = report.crowdDataClass ?? "";
  const line = (r: Record<string, unknown>) =>
    [...COLUMNS.map((c) => (r[c] === null || r[c] === undefined ? "" : String(r[c]))), cls].join(",");
  return [header, ...report.rows.map(line), line({ ...report.totals, date: "TOTAL" })].join("\r\n") + "\r\n";
}
