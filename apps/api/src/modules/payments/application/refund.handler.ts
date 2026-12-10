import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { BOOKING_REFUND_DUE } from "../../booking/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import { PAYMENT_REFUND_REQUESTED, PaymentService } from "./payment.service.js";

const RefundDue = z.object({ bookingId: z.uuid(), reason: z.string() });
const RefundRequested = z.object({ paymentRowId: z.uuid(), extraPaymentId: z.string().optional() });

/** Refunds run from the outbox so a Razorpay outage is retried, never lost (ADR-047). */
@Injectable()
export class RefundHandler implements OnModuleInit {
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(PaymentService) private readonly payments: PaymentService,
  ) {}

  onModuleInit(): void {
    this.dispatcher.register(BOOKING_REFUND_DUE, async (event) => {
      const p = RefundDue.parse(event.payload);
      await this.payments.refundForBooking(p.bookingId, p.reason);
    });
    this.dispatcher.register(PAYMENT_REFUND_REQUESTED, async (event) => {
      const p = RefundRequested.parse(event.payload);
      await this.payments.refundRequested(p.paymentRowId, p.extraPaymentId);
    });
  }
}
