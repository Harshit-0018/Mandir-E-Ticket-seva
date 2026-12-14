import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  AlertListQuery,
  CounterKey,
  CounterKeyList,
  CreateCounterKeyBody,
  CreatedCounterKey,
  CrowdAlert,
  CrowdAlertList,
  CrowdForecast,
  ModelRunList,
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
  CrowdOutlook,
} from "@mds/contracts";
import { z } from "zod";
import { AppException } from "../../../common/app-exception.js";
import { CurrentTempleScope, RequireTemplePermission } from "../../../common/auth/access.js";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { OutlookService } from "../application/outlook.service.js";
import { Clock } from "../../../common/clock.js";
import { AlertService } from "../application/alert.service.js";
import { CounterService } from "../application/counter.service.js";
import { CrowdSettingsService } from "../application/crowd-settings.service.js";
import { ForecastService } from "../application/forecast.service.js";
import { DashboardService } from "../application/dashboard.service.js";
import { InsightsService } from "../application/insights.service.js";
import { ObservationService } from "../application/observation.service.js";
import { SimulatorService } from "../application/simulator.service.js";

const Uuid = z.uuid();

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
    @Inject(ForecastService) private readonly forecasts: ForecastService,
    @Inject(AlertService) private readonly alerts: AlertService,
    @Inject(CounterService) private readonly counters: CounterService,
    @Inject(OutlookService) private readonly outlooks: OutlookService,
  ) {}

  @Get("dashboard")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Today: bookings, admissions, crowd, pauses and announcements" })
  @ApiResponse({ status: 200, standardSchema: OpsDashboard })
  today(@CurrentTempleScope() scope: TempleScope): Promise<OpsDashboard> {
    return this.dashboard.today(scope.templeId);
  }

  @Get("crowd/outlook")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "The crowd outlook devotees see on the website and app (ADR-051)" })
  @ApiResponse({ status: 200, standardSchema: CrowdOutlook })
  outlook(@CurrentTempleScope() scope: TempleScope): Promise<CrowdOutlook> {
    return this.outlooks.outlook(scope.templeId);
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

  // ---------- R3: forecasts, alerts, counter devices ----------

  @Get("crowd/forecast")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Hourly waiting-time forecast for the next 14 days, with the model's accuracy" })
  @ApiResponse({ status: 200, standardSchema: CrowdForecast })
  forecast(@CurrentTempleScope() scope: TempleScope): Promise<CrowdForecast> {
    return this.forecasts.forecast(scope.templeId);
  }

  @Get("crowd/model-runs")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Recent forecaster runs: training data, held-out accuracy, skips and failures" })
  @ApiResponse({ status: 200, standardSchema: ModelRunList })
  modelRuns(@CurrentTempleScope() scope: TempleScope): Promise<ModelRunList> {
    return this.forecasts.runs(scope.templeId);
  }

  @Get("crowd/alerts")
  @RequireTemplePermission("crowd.read")
  @ApiOperation({ summary: "Crowd alerts: in effect now (default) or of the last 7 days" })
  @ApiResponse({ status: 200, standardSchema: CrowdAlertList })
  listAlerts(
    @CurrentTempleScope() scope: TempleScope,
    @Query({ schema: AlertListQuery }) q: AlertListQuery,
  ): Promise<CrowdAlertList> {
    return this.alerts.list(scope.templeId, q.state);
  }

  @Post("crowd/alerts/:alertId/acknowledge")
  @HttpCode(200)
  @RequireTemplePermission("crowd.record")
  @ApiOperation({ summary: "Mark an alert as seen by staff (idempotent)" })
  @ApiResponse({ status: 200, standardSchema: CrowdAlert })
  acknowledge(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("alertId", { schema: Uuid }) alertId: string,
    @RequestId() requestId?: string,
  ): Promise<CrowdAlert> {
    return this.alerts.acknowledge(scope.templeId, alertId, p, requestId);
  }

  @Get("crowd/counter-keys")
  @RequireTemplePermission("temple.settings.manage")
  @ApiOperation({
    summary: "Keys of the temple's counter devices (the keys themselves are never shown again)",
  })
  @ApiResponse({ status: 200, standardSchema: CounterKeyList })
  counterKeys(@CurrentTempleScope() scope: TempleScope): Promise<CounterKeyList> {
    return this.counters.list(scope.templeId);
  }

  @Post("crowd/counter-keys")
  @RequireTemplePermission("temple.settings.manage")
  @ApiOperation({ summary: "Create a key for a counter device or counting app; the key is returned once" })
  @ApiResponse({ status: 201, standardSchema: CreatedCounterKey })
  createCounterKey(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: CreateCounterKeyBody }) body: CreateCounterKeyBody,
    @RequestId() requestId?: string,
  ): Promise<CreatedCounterKey> {
    return this.counters.create(scope.templeId, p, body, requestId);
  }

  @Post("crowd/counter-keys/:keyId/revoke")
  @HttpCode(200)
  @RequireTemplePermission("temple.settings.manage")
  @ApiOperation({ summary: "Revoke a device key; the device's readings stop being accepted at once" })
  @ApiResponse({ status: 200, standardSchema: CounterKey })
  revokeCounterKey(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("keyId", { schema: Uuid }) keyId: string,
    @RequestId() requestId?: string,
  ): Promise<CounterKey> {
    return this.counters.revoke(scope.templeId, keyId, p, requestId);
  }
}
