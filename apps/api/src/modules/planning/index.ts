import { Module } from "@nestjs/common";
import { CalendarModule } from "../calendar/index.js";
import { CatalogModule } from "../catalog/index.js";
import { CrowdModule } from "../crowd/index.js";
import { SchedulingModule } from "../scheduling/index.js";
import { BestTimeService } from "./application/best-time.service.js";
import { TripPlannerService } from "./application/trip-planner.service.js";
import { PlanningController } from "./http/planning.controller.js";

export { BestTimeService } from "./application/best-time.service.js";
export { TripPlannerService } from "./application/trip-planner.service.js";

/** Trip planner and "best time to visit" (R3, ADR-044). Read-only; builds on catalog, crowd, calendar, scheduling. */
@Module({
  imports: [CatalogModule, CrowdModule, CalendarModule, SchedulingModule],
  controllers: [PlanningController],
  providers: [TripPlannerService, BestTimeService],
  exports: [TripPlannerService, BestTimeService],
})
export class PlanningModule {}
