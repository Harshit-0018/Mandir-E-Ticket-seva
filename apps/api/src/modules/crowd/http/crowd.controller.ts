import { Body, Controller, Get, Inject, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  CrowdPattern,
  CrowdSettings,
  CurrentCrowd,
  DataSourceList,
  Observation,
  ObservationList,
  OpsDashboard,
  RecordObservationBody,
  SimulateBody,
  SimulateResult,
} from "@mds/contracts";
import { z } from "zod";
import { AppException } from "../../../common/app-exception.js";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { Clock } from "../../../common/clock.js";
import { CrowdSettingsService } from "../application/crowd-settings.service.js";
import { DashboardService } from "../application/dashboard.service.js";
import { InsightsService } from "../application/insights.service.js";
import { ObservationService } from "../application/observation.service.js";
import { SimulatorService } from "../application/simulator.service.js";

const ObservationQuery = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});

/** Temple workspace: crowd observations, settings, sources, demo simulation and the operations dashboard. */
@ApiTags("crowd")
@Controller("temples/:templeId")
export class CrowdController {
  constructor(
    @Inject(ObservationService) private readonly observations: ObservationService,
    @Inject(CrowdSettingsService) private readonly settings: CrowdSettingsService,
    @Inject(InsightsService) private readonly insights: InsightsService,
    @Inject(SimulatorService) private readonly simulator: SimulatorService,
    @Inject(DashboardService) private readonly dashboard: DashboardService,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  @Get("dashboard")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Today: bookings, admissions, crowd, pauses and announcements" })
  @ApiResponse({ status: 200, standardSchema: OpsDashboard })
  today(@CurrentTempleScope() scope: TempleScope): Promise<OpsDashboard> {
    return this.dashboard.today(scope.templeId);
  }

  @Get("crowd/current")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Latest crowd snapshot per zone, with provenance" })
  @ApiResponse({ status: 200, standardSchema: CurrentCrowd })
  current(@CurrentTempleScope() scope: TempleScope): Promise<CurrentCrowd> {
    return this.observations.current(scope.templeId);
  }

  @Get("crowd/observations")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({
    summary: "Observations in a time range (default: the last 24 hours, newest first, max 200)",
  })
  @ApiResponse({ status: 200, standardSchema: ObservationList })
  list(
    @CurrentTempleScope() scope: TempleScope,
    @Query({ schema: ObservationQuery }) q: z.infer<typeof ObservationQuery>,
  ): Promise<ObservationList> {
    const to = q.to ? new Date(q.to) : this.clock.now();
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 86_400_000);
    if (from > to || to.getTime() - from.getTime() > 31 * 86_400_000) {
      throw new AppException("VALIDATION_FAILED", 400, "Invalid range", "Use a range of at most 31 days.");
    }
    return this.observations.list(scope.templeId, from, to);
  }

  @Post("crowd/observations")
  @RequireTemplePermission("crowd.record")
  @ApiOperation({
    summary: "Record what staff see now: queue length, waiting minutes or density level (1–4)",
  })
  @ApiResponse({ status: 201, standardSchema: Observation })
  record(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: RecordObservationBody }) body: RecordObservationBody,
    @RequestId() requestId?: string,
  ): Promise<Observation> {
    return this.observations.record(scope.templeId, p, body, requestId);
  }

  @Get("crowd/pattern")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Weekday × hour waiting-time pattern" })
  @ApiResponse({ status: 200, standardSchema: CrowdPattern })
  pattern(@CurrentTempleScope() scope: TempleScope): Promise<CrowdPattern> {
    return this.insights.pattern(scope.templeId);
  }

  @Get("crowd/settings")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Crowd settings: nominal throughput, freshness, level thresholds" })
  @ApiResponse({ status: 200, standardSchema: CrowdSettings })
  getSettings(@CurrentTempleScope() scope: TempleScope): Promise<CrowdSettings> {
    return this.settings.get(scope.templeId);
  }

  @Put("crowd/settings")
  @RequireTemplePermission("temple.settings.manage")
  @ApiOperation({ summary: "Update crowd settings" })
  @ApiResponse({ status: 200, standardSchema: CrowdSettings })
  putSettings(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: CrowdSettings }) body: CrowdSettings,
    @RequestId() requestId?: string,
  ): Promise<CrowdSettings> {
    return this.settings.update(scope.templeId, p, body, requestId);
  }

  @Get("crowd/sources")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Crowd data sources of the temple" })
  @ApiResponse({ status: 200, standardSchema: DataSourceList })
  sources(@CurrentTempleScope() scope: TempleScope): Promise<DataSourceList> {
    return this.settings.listSources(scope.templeId);
  }

  @Post("crowd/simulate")
  @RequireTemplePermission("temple.settings.manage")
  @ApiOperation({ summary: "DEMO temples only: generate simulated history and keep it running" })
  @ApiResponse({ status: 201, standardSchema: SimulateResult })
  simulate(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: SimulateBody }) body: SimulateBody,
    @RequestId() requestId?: string,
  ): Promise<SimulateResult> {
    return this.simulator.backfill(scope.templeId, p, body.days, requestId);
  }
}
