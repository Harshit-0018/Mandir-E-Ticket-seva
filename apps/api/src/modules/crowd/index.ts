import { Module } from "@nestjs/common";
import { BookingModule } from "../booking/index.js";
import { CalendarModule } from "../calendar/index.js";
import { CatalogModule } from "../catalog/index.js";
import { OperationsModule } from "../operations/index.js";
import { SchedulingModule } from "../scheduling/index.js";
import { TicketingModule } from "../ticketing/index.js";
import { AlertService } from "./application/alert.service.js";
import { CounterService } from "./application/counter.service.js";
import { CrowdSettingsService } from "./application/crowd-settings.service.js";
import { ForecastService } from "./application/forecast.service.js";
import { CrowdSweeper } from "./application/crowd-sweeper.js";
import { CrowdWatchPushHandler } from "./application/crowd-watch-push.handler.js";
import { CrowdWatchService } from "./application/crowd-watch.service.js";
import { DashboardService } from "./application/dashboard.service.js";
import { InsightsService } from "./application/insights.service.js";
import { ObservationService } from "./application/observation.service.js";
import { OutlookService } from "./application/outlook.service.js";
import { PublicTempleResolver } from "./application/public-temple.resolver.js";
import { SimulatorService } from "./application/simulator.service.js";
import { CrowdController } from "./http/crowd.controller.js";
import { CrowdWatchController } from "./http/crowd-watch.controller.js";
import { IngestController } from "./http/ingest.controller.js";
import { PublicCrowdController } from "./http/public-crowd.controller.js";

export { CrowdSettingsService } from "./application/crowd-settings.service.js";
export { CrowdSweeper } from "./application/crowd-sweeper.js";
export { SimulatorService } from "./application/simulator.service.js";
export { ObservationService } from "./application/observation.service.js";
export { InsightsService } from "./application/insights.service.js";
export { OutlookService } from "./application/outlook.service.js";
export { PublicTempleResolver } from "./application/public-temple.resolver.js";
export { AlertService } from "./application/alert.service.js";
export { ForecastService } from "./application/forecast.service.js";
export { CrowdWatchService } from "./application/crowd-watch.service.js";

/**
 * Crowd intelligence: v1 (M6) observations, snapshots, patterns, recommendations, live stream, dashboard;
 * v2 (R3) forecasts, festival-peak warnings, vigilance alerts and authorised counter devices.
 */
@Module({
  imports: [
    BookingModule,
    CalendarModule,
    CatalogModule,
    OperationsModule,
    SchedulingModule,
    TicketingModule,
  ],
  controllers: [CrowdController, PublicCrowdController, IngestController, CrowdWatchController],
  providers: [
    CrowdSettingsService,
    ObservationService,
    InsightsService,
    SimulatorService,
    CrowdSweeper,
    DashboardService,
    PublicTempleResolver,
    ForecastService,
    AlertService,
    CounterService,
    OutlookService,
    CrowdWatchService,
    CrowdWatchPushHandler,
  ],
  exports: [
    AlertService,
    ForecastService,
    CrowdSweeper,
    SimulatorService,
    CrowdSettingsService,
    ObservationService,
    InsightsService,
    PublicTempleResolver,
    OutlookService,
    CrowdWatchService,
  ],
})
export class CrowdModule {}
