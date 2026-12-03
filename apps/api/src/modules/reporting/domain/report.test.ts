import { describe, expect, it } from "vitest";
import { daysInclusive, toCsv, totals, validRange } from "./report.js";

const row = (date: string, over: Partial<Record<string, number | null>> = {}) => ({
  date,
  slots: 4,
  capacity: 400,
  bookings: 10,
  bookedPax: 30,
  cancelled: 1,
  admitted: 25,
  noShows: 1,
  crowdReports: 2,
  avgReportedWaitMinutes: 20,
  waitReports: 2,
  ...over,
});

describe("report domain", () => {
  it("counts days inclusively and limits the range to 92 days", () => {
    expect(daysInclusive("2026-12-01", "2026-12-01")).toBe(1);
    expect(daysInclusive("2026-12-01", "2026-12-31")).toBe(31);
    expect(validRange("2026-12-02", "2026-12-01")).toBe(false);
    expect(validRange("2026-10-01", "2026-12-31")).toBe(true); // 92 days
    expect(validRange("2026-10-01", "2027-01-01")).toBe(false);
  });

  it("sums counts and weights the average wait by reports", () => {
    const t = totals([
      row("2026-12-01"),
      row("2026-12-02", { avgReportedWaitMinutes: 50, waitReports: 1 }),
      row("2026-12-03", { avgReportedWaitMinutes: null, waitReports: 0, crowdReports: 0 }),
    ] as never);
    expect(t.bookedPax).toBe(90);
    expect(t.crowdReports).toBe(4);
    expect(t.avgReportedWaitMinutes).toBe(30); // (20×2 + 50×1) / 3
  });

  it("has no average when nobody reported a wait", () => {
    expect(
      totals([row("2026-12-01", { avgReportedWaitMinutes: null, waitReports: 0 })] as never)
        .avgReportedWaitMinutes,
    ).toBeNull();
  });

  it("writes CSV with a totals row and the crowd data class", () => {
    const rows = [row("2026-12-01")];
    const csv = toCsv({
      templeId: "00000000-0000-0000-0000-000000000000",
      from: "2026-12-01",
      to: "2026-12-01",
      timeZone: "Asia/Kolkata",
      crowdDataClass: "SIMULATED",
      generatedAt: "2026-12-03T00:00:00.000Z",
      rows,
      totals: totals(rows as never),
    } as never);
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe(
      "date,slots,capacity,bookings,bookedPax,cancelled,admitted,noShows,crowdReports,avgReportedWaitMinutes,crowdDataClass",
    );
    expect(lines[1]).toBe("2026-12-01,4,400,10,30,1,25,1,2,20,SIMULATED");
    expect(lines[2]?.startsWith("TOTAL,4,400")).toBe(true);
  });
});
