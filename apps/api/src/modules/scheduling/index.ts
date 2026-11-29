import { Module } from "@nestjs/common";
import { AvailabilityService } from "./application/availability.service.js";
import { ScheduleSweeper } from "./application/schedule-sweeper.js";
import { ScheduleService } from "./application/schedule.service.js";
import { AvailabilityController } from "./http/availability.controller.js";
import { ScheduleController } from "./http/schedule.controller.js";

export { ScheduleService } from "./application/schedule.service.js";
export { ScheduleSweeper } from "./application/schedule-sweeper.js";

@Module({
  controllers: [ScheduleController, AvailabilityController],
  providers: [ScheduleService, AvailabilityService, ScheduleSweeper],
  exports: [ScheduleService, ScheduleSweeper],
})
export class SchedulingModule {}
