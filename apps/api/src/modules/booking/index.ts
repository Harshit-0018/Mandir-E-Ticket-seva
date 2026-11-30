import { Module } from "@nestjs/common";
import { BookingEmailHandler } from "./application/booking-email.handler.js";
import { BookingService } from "./application/booking.service.js";
import { HoldSweeper } from "./application/hold-sweeper.js";
import { IdempotencyService } from "./application/idempotency.service.js";
import { BookingController, TempleBookingsController } from "./http/booking.controller.js";

export { HoldSweeper } from "./application/hold-sweeper.js";
export { BookingService } from "./application/booking.service.js";

@Module({
  controllers: [BookingController, TempleBookingsController],
  providers: [BookingService, IdempotencyService, HoldSweeper, BookingEmailHandler],
  exports: [BookingService, HoldSweeper],
})
export class BookingModule {}
