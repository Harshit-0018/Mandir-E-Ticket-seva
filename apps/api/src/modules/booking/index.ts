import { CircleService } from "./application/circle.service.js";
import { CircleController } from "./http/circle.controller.js";
export { CircleService };
import { DemoQueueService } from "./application/demo-queue.service.js";
import { DemoQueueController } from "./http/demo-queue.controller.js";
export { DemoQueueService };
import { Module } from "@nestjs/common";
import { OperationsModule } from "../operations/index.js";
import { PassesModule } from "../passes/index.js";
import { BookingEmailHandler } from "./application/booking-email.handler.js";
import { BookingPushHandler } from "./application/booking-push.handler.js";
import { EmergencyNotifyHandler } from "./application/emergency-notify.handler.js";
import { BookingService } from "./application/booking.service.js";
import { HoldSweeper } from "./application/hold-sweeper.js";
import { IdempotencyService } from "./application/idempotency.service.js";
import { WaitlistEmailHandler } from "./application/waitlist-email.handler.js";
import { SavedAttendeesService } from "./application/saved-attendees.service.js";
import { WaitlistService } from "./application/waitlist.service.js";
import { BookingController, TempleBookingsController } from "./http/booking.controller.js";
import { SavedAttendeesController } from "./http/saved-attendees.controller.js";
import { WaitlistController } from "./http/waitlist.controller.js";

export { HoldSweeper } from "./application/hold-sweeper.js";
export {
  type AdmissionView,
  BOOKING_REFUND_DUE,
  BookingService,
  passWindow,
} from "./application/booking.service.js";
export { IdempotencyService } from "./application/idempotency.service.js";
export { WaitlistService } from "./application/waitlist.service.js";
export { SavedAttendeesService } from "./application/saved-attendees.service.js";

@Module({
  imports: [PassesModule, OperationsModule],
  controllers: [
    CircleController,
    DemoQueueController,
    BookingController,
    TempleBookingsController,
    WaitlistController,
    SavedAttendeesController,
  ],
  providers: [
    CircleService,
    DemoQueueService,
    BookingService,
    IdempotencyService,
    HoldSweeper,
    BookingEmailHandler,
    BookingPushHandler,
    EmergencyNotifyHandler,
    WaitlistService,
    SavedAttendeesService,
    WaitlistEmailHandler,
  ],
  exports: [
    CircleService,
    DemoQueueService,
    BookingService,
    HoldSweeper,
    IdempotencyService,
    WaitlistService,
    SavedAttendeesService,
  ],
})
export class BookingModule {}
