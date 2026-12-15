import { Global, Module } from "@nestjs/common";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { EMAIL_SENDER, type EmailSender } from "./application/email-sender.js";
import { PUSH_SENDER, type PushSender } from "./application/push-sender.js";
import { PushService } from "./application/push.service.js";
import { DevMailboxController } from "./http/dev-mailbox.controller.js";
import { PushController } from "./http/push.controller.js";
import { CapturePushSender, ExpoPushSender, LogPushSender } from "./infra/push-senders.js";
import {
  BrevoEmailSender,
  CaptureEmailSender,
  LogEmailSender,
  SmtpEmailSender,
} from "./infra/email-senders.js";

export { EMAIL_SENDER, type EmailSender, type EmailMessage } from "./application/email-sender.js";
export { PUSH_SENDER, type PushSender, type PushMessage } from "./application/push-sender.js";
export { PushService } from "./application/push.service.js";
export {
  crowdAlertCopy,
  type CrowdAlertFacts,
  crowdLowCopy,
  type CrowdLowFacts,
} from "./application/push-templates.js";
export { emergencyCopy, emergencyEmail, type EmergencyFacts } from "./application/emergency-copy.js";
export { CapturePushSender } from "./infra/push-senders.js";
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
  controllers: [DevMailboxController, PushController],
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
    {
      provide: PUSH_SENDER,
      inject: [ENV],
      useFactory: (env: Env): PushSender => {
        const transport = env.PUSH_TRANSPORT ?? (env.NODE_ENV === "production" ? "expo" : "log");
        if (transport === "expo") return new ExpoPushSender(env.EXPO_ACCESS_TOKEN);
        if (transport === "capture") return new CapturePushSender();
        if (transport === "off")
          return {
            send: (m) => Promise.resolve(m.map(() => ({ ok: false, deviceGone: false, error: "off" }))),
          };
        return new LogPushSender();
      },
    },
    PushService,
  ],
  exports: [EMAIL_SENDER, PUSH_SENDER, PushService],
})
export class NotificationsModule {}
