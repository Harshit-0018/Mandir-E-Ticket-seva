import { Module } from "@nestjs/common";
import { OperationsModule } from "../operations/index.js";
import { AvailabilityService } from "./application/availability.service.js";
import { ScheduleSweeper } from "./application/schedule-sweeper.js";
import { ScheduleService } from "./application/schedule.service.js";
import { AvailabilityController, PublicSlotController } from "./http/availability.controller.js";
import { ScheduleController } from "./http/schedule.controller.js";

export { ScheduleService } from "./application/schedule.service.js";
export { AvailabilityService } from "./application/availability.service.js";
export { ScheduleSweeper } from "./application/schedule-sweeper.js";
/** IST calendar helpers shared with booking. */
export { addDays, istToday, utcToIstMinute } from "./domain/materialiser.js";

@Module({
  imports: [OperationsModule],
  controllers: [ScheduleController, AvailabilityController, PublicSlotController],
  providers: [ScheduleService, AvailabilityService, ScheduleSweeper],
  exports: [ScheduleService, ScheduleSweeper, AvailabilityService],
})
export class SchedulingModule {}
