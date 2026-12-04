import { Global, Module } from "@nestjs/common";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { EMAIL_SENDER, type EmailSender } from "./application/email-sender.js";
import { DevMailboxController } from "./http/dev-mailbox.controller.js";
import {
  BrevoEmailSender,
  CaptureEmailSender,
  LogEmailSender,
  SmtpEmailSender,
} from "./infra/email-senders.js";

export { EMAIL_SENDER, type EmailSender, type EmailMessage } from "./application/email-sender.js";
export {
  bookingCancelledEmail,
  bookingConfirmedEmail,
  type BookingEmail,
  invitationEmail,
  signInOtpEmail,
  waitlistOfferEmail,
  type WaitlistOfferEmail,
} from "./application/templates.js";

@Global()
@Module({
  controllers: [DevMailboxController],
  providers: [
    {
      provide: EMAIL_SENDER,
      inject: [ENV],
      useFactory: (env: Env): EmailSender => {
        if (env.EMAIL_TRANSPORT === "smtp") return new SmtpEmailSender(env.SMTP_URL!, env.EMAIL_FROM);
        if (env.EMAIL_TRANSPORT === "brevo") return new BrevoEmailSender(env.BREVO_API_KEY!, env.EMAIL_FROM);
        if (env.EMAIL_TRANSPORT === "capture") return new CaptureEmailSender();
        return new LogEmailSender();
      },
    },
  ],
  exports: [EMAIL_SENDER],
})
export class NotificationsModule {}
