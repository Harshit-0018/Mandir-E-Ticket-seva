import { Module } from "@nestjs/common";
import { BookingModule } from "../booking/index.js";
import { PaymentService } from "./application/payment.service.js";
import { RazorpayClient } from "./application/razorpay.client.js";
import { RefundHandler } from "./application/refund.handler.js";
import { PaymentController } from "./http/payment.controller.js";

export { PaymentService, PAYMENT_REFUND_REQUESTED } from "./application/payment.service.js";

/** Paid darshan through Razorpay, test mode (ADR-047). */
@Module({
  imports: [BookingModule],
  controllers: [PaymentController],
  providers: [PaymentService, RazorpayClient, RefundHandler],
  exports: [PaymentService],
})
export class PaymentsModule {}
