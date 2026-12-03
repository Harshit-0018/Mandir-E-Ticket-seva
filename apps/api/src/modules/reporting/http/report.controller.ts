import { Controller, Get, Inject, Query, Res } from "@nestjs/common";
import { ApiOperation, ApiProduces, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ProblemDetails, ReportQuery, TempleReport } from "@mds/contracts";
import type { Response } from "express";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { ReportService } from "../application/report.service.js";
import { toCsv } from "../domain/report.js";

@ApiTags("reports")
@Controller("temples/:templeId/reports")
export class ReportController {
  constructor(@Inject(ReportService) private readonly reports: ReportService) {}

  @Get("daily")
  @RequireTemplePermission("reports.read")
  @ApiOperation({
    summary:
      "Daily totals of slots, bookings, entries and crowd reports for up to 92 days (no personal data)",
  })
  @ApiProduces("application/json", "text/csv")
  @ApiResponse({ status: 200, standardSchema: TempleReport })
  @ApiResponse({ status: 400, description: "Range longer than 92 days", standardSchema: ProblemDetails })
  async daily(
    @CurrentTempleScope() scope: TempleScope,
    @Query({ schema: ReportQuery }) q: ReportQuery,
    @Res({ passthrough: true }) res: Response,
  ): Promise<TempleReport | string> {
    const report = await this.reports.daily(scope.templeId, q.from, q.to);
    res.setHeader("Cache-Control", "private, no-store");
    if (q.format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="report-${q.from}-to-${q.to}.csv"`);
      return toCsv(report);
    }
    return report;
  }
}
