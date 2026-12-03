import { Module } from "@nestjs/common";
import { BookingModule } from "../booking/index.js";
import { CatalogModule } from "../catalog/index.js";
import { PassesModule } from "../passes/index.js";
import { CheckInService } from "./application/check-in.service.js";
import { CheckInController } from "./http/check-in.controller.js";

/** Gate check-in (M5): verifies passes and records admissions. */
@Module({
  imports: [BookingModule, CatalogModule, PassesModule],
  controllers: [CheckInController],
  providers: [CheckInService],
})
export class TicketingModule {}
