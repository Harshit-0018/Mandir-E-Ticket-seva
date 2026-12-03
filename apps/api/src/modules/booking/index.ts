import { Module } from "@nestjs/common";
import { OperationsModule } from "../operations/index.js";
import { PassesModule } from "../passes/index.js";
import { BookingEmailHandler } from "./application/booking-email.handler.js";
import { BookingService } from "./application/booking.service.js";
import { HoldSweeper } from "./application/hold-sweeper.js";
import { IdempotencyService } from "./application/idempotency.service.js";
import { BookingController, TempleBookingsController } from "./http/booking.controller.js";

export { HoldSweeper } from "./application/hold-sweeper.js";
export { type AdmissionView, BookingService, passWindow } from "./application/booking.service.js";
export { IdempotencyService } from "./application/idempotency.service.js";

@Module({
  imports: [PassesModule, OperationsModule],
  controllers: [BookingController, TempleBookingsController],
  providers: [BookingService, IdempotencyService, HoldSweeper, BookingEmailHandler],
  exports: [BookingService, HoldSweeper, IdempotencyService],
})
export class BookingModule {}
