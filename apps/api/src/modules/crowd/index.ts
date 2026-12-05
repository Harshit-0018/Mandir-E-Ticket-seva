import { Module } from "@nestjs/common";
import { BookingModule } from "../booking/index.js";
import { OperationsModule } from "../operations/index.js";
import { SchedulingModule } from "../scheduling/index.js";
import { TicketingModule } from "../ticketing/index.js";
import { CrowdSettingsService } from "./application/crowd-settings.service.js";
import { CrowdSweeper } from "./application/crowd-sweeper.js";
import { DashboardService } from "./application/dashboard.service.js";
import { InsightsService } from "./application/insights.service.js";
import { ObservationService } from "./application/observation.service.js";
import { PublicTempleResolver } from "./application/public-temple.resolver.js";
import { SimulatorService } from "./application/simulator.service.js";
import { CrowdController } from "./http/crowd.controller.js";
import { PublicCrowdController } from "./http/public-crowd.controller.js";

export { CrowdSettingsService } from "./application/crowd-settings.service.js";
export { CrowdSweeper } from "./application/crowd-sweeper.js";
export { SimulatorService } from "./application/simulator.service.js";
export { ObservationService } from "./application/observation.service.js";
export { InsightsService } from "./application/insights.service.js";
export { PublicTempleResolver } from "./application/public-temple.resolver.js";

/** Crowd intelligence v1 (M6): observations, snapshots, patterns, recommendations, live stream, dashboard. */
@Module({
  imports: [BookingModule, OperationsModule, SchedulingModule, TicketingModule],
  controllers: [CrowdController, PublicCrowdController],
  providers: [
    CrowdSettingsService,
    ObservationService,
    InsightsService,
    SimulatorService,
    CrowdSweeper,
    DashboardService,
    PublicTempleResolver,
  ],
  exports: [
    CrowdSweeper,
    SimulatorService,
    CrowdSettingsService,
    ObservationService,
    InsightsService,
    PublicTempleResolver,
  ],
})
export class CrowdModule {}
