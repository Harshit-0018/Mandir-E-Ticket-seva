import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { DRIZZLE, type Database } from "../../infra/database/database.module.js";
import { AuditService } from "../audit/index.js";
import { EMAIL_SENDER, type EmailSender } from "../notifications/index.js";
import { AUTH, createAuth } from "./application/auth.js";
import { AuthGuard } from "./application/auth.guard.js";
import { MeService } from "./application/me.service.js";
import { UserLifecycleService } from "./application/user-lifecycle.service.js";
import { MeController } from "./http/me.controller.js";

export { AUTH, AUTH_BASE_PATH, CLIENT_IP_HEADER, type Auth } from "./application/auth.js";
export { UserLifecycleService } from "./application/user-lifecycle.service.js";

@Global()
@Module({
  controllers: [MeController],
  providers: [
    {
      provide: AUTH,
      inject: [ENV, DRIZZLE, EMAIL_SENDER, AuditService],
      useFactory: (env: Env, db: Database, email: EmailSender, audit: AuditService) =>
        createAuth({
          env,
          db,
          email,
          onUserCreated: (u) =>
            db.transaction((tx) =>
              audit.record(tx, {
                actor: { userId: u.id, email: u.email },
                action: "user.signed_up",
                entity: "user",
                entityId: u.id,
              }),
            ),
        }),
    },
    { provide: APP_GUARD, useClass: AuthGuard },
    MeService,
    UserLifecycleService,
  ],
  exports: [AUTH, UserLifecycleService],
})
export class IdentityModule {}
