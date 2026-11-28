import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { TempleRole } from "@mds/contracts";
import { z } from "zod";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { EMAIL_SENDER, type EmailSender, invitationEmail } from "../../notifications/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import { INVITATION_TTL_DAYS } from "../domain/invitation.js";
import { INVITATION_CREATED } from "./tenancy.service.js";

const Payload = z.object({
  email: z.string(),
  role: TempleRole,
  templeName: z.string(),
  inviterName: z.string(),
  token: z.string(),
});

/** Sends the invitation email when the outbox delivers tenancy.invitation_created. */
@Injectable()
export class InvitationEmailHandler implements OnModuleInit {
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    this.dispatcher.register(INVITATION_CREATED, async (event) => {
      const p = Payload.parse(event.payload);
      const link = `${this.env.CONSOLE_URL.replace(/\/$/, "")}/invitations/accept#token=${encodeURIComponent(p.token)}`;
      await this.email.send(
        invitationEmail(p.email, {
          templeName: p.templeName,
          role: p.role,
          inviterName: p.inviterName,
          link,
          days: INVITATION_TTL_DAYS,
        }),
      );
    });
  }
}
