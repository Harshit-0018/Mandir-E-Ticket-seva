import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { users } from "../../identity/infra/schema.js";
import { EMAIL_SENDER, type EmailSender } from "../../notifications/index.js";
import { OutboxDispatcher } from "../../outbox/index.js";
import { platformRoles } from "../infra/schema.js";
import { JOIN_REQUEST_RECEIVED } from "./pilot.service.js";

const Payload = z.object({ id: z.uuid(), templeName: z.string(), city: z.string(), state: z.string() });

/** Tells platform administrators about a new "For temples" request (addresses looked up at send time). */
@Injectable()
export class JoinRequestEmailHandler implements OnModuleInit {
  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    this.dispatcher.register(JOIN_REQUEST_RECEIVED, async (event) => {
      const p = Payload.parse(event.payload);
      const admins = await this.db
        .select({ email: users.email })
        .from(platformRoles)
        .innerJoin(users, eq(users.id, platformRoles.userId))
        .where(eq(platformRoles.role, "platform_admin"));
      const link = `${this.env.CONSOLE_URL.replace(/\/$/, "")}/admin/temple-requests`;
      for (const { email } of admins) {
        if (email.endsWith("@deleted.invalid")) continue;
        await this.email.send({
          to: email,
          subject: `New temple request: ${p.templeName}, ${p.city}`,
          text: `A temple has asked to join Mandir Darshan Seva.\n\n${p.templeName}\n${p.city}, ${p.state}\n\nOpen the request in the console: ${link}\n`,
        });
      }
    });
  }
}
