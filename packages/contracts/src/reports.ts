import { z } from "zod";
import { DataClass } from "./provenance.js";

const IsoDate = z.iso.date();

/** Longest period one report covers. */
export const REPORT_MAX_DAYS = 92;

export const ReportQuery = z.object({
  from: IsoDate,
  to: IsoDate,
  format: z.enum(["json", "csv"]).default("json"),
});
export type ReportQuery = z.infer<typeof ReportQuery>;

const Counts = z.object({
  /** Darshan slots that existed (open or full). */
  slots: z.number().int(),
  /** Places offered across those slots. */
  capacity: z.number().int(),
  /** Confirmed, attended or no-show bookings (not cancelled). */
  bookings: z.number().int(),
  /** People in those bookings. */
  bookedPax: z.number().int(),
  cancelled: z.number().int(),
  /** People admitted at the gates. */
  admitted: z.number().int(),
  noShows: z.number().int(),
  /** Staff crowd reports filed (or simulated readings on a demo temple). */
  crowdReports: z.number().int(),
  /** Mean waiting minutes across reports that stated a wait; null when none did. */
  avgReportedWaitMinutes: z.number().nullable(),
});

export const DailyReportRow = Counts.extend({ date: IsoDate });
export type DailyReportRow = z.infer<typeof DailyReportRow>;

/**
 * Aggregated daily operations report for one temple (M7). No personal data. Crowd figures carry
 * the class of their source data (OBSERVED, or SIMULATED on demo temples) — ADR-017.
 */
export const TempleReport = z.object({
  templeId: z.uuid(),
  from: IsoDate,
  to: IsoDate,
  timeZone: z.literal("Asia/Kolkata"),
  crowdDataClass: DataClass.nullable(),
  generatedAt: z.iso.datetime(),
  rows: z.array(DailyReportRow),
  totals: Counts,
});
export type TempleReport = z.infer<typeof TempleReport>;
