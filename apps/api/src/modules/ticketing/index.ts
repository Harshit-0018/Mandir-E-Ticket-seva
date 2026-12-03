import { Module } from "@nestjs/common";
import { BookingModule } from "../booking/index.js";
import { CatalogModule } from "../catalog/index.js";
import { PassesModule } from "../passes/index.js";
import { CheckInStatsService } from "./application/check-in-stats.service.js";
import { CheckInService } from "./application/check-in.service.js";
import { CheckInController } from "./http/check-in.controller.js";

export { CheckInStatsService } from "./application/check-in-stats.service.js";

/** Gate check-in (M5): verifies passes and records admissions. */
@Module({
  imports: [BookingModule, CatalogModule, PassesModule],
  controllers: [CheckInController],
  providers: [CheckInService, CheckInStatsService],
  exports: [CheckInStatsService],
})
export class TicketingModule {}
