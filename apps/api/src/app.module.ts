import { randomUUID } from "node:crypto";
import { ShutdownModule } from "./common/shutdown.js";
import { Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";
import { AppConfigModule, ENV } from "./config/config.module.js";
import type { Env } from "./config/env.js";
import { CacheModule } from "./infra/cache/cache.module.js";
import { MonitoringModule } from "./infra/monitoring/monitoring.module.js";
import { DatabaseModule } from "./infra/database/database.module.js";
import { AuditModule } from "./modules/audit/index.js";
import { AssistantModule } from "./modules/assistant/index.js";
import { PlanningModule } from "./modules/planning/index.js";
import { CalendarModule } from "./modules/calendar/index.js";
import { CatalogModule } from "./modules/catalog/index.js";
import { CrowdModule } from "./modules/crowd/index.js";
import { OperationsModule } from "./modules/operations/index.js";
import { LiveModule } from "./infra/live/live.module.js";
import { SchedulingModule } from "./modules/scheduling/index.js";
import { BookingModule } from "./modules/booking/index.js";
import { PaymentsModule } from "./modules/payments/index.js";
import { WhatsappModule } from "./modules/whatsapp/index.js";
import { PassesModule } from "./modules/passes/index.js";
import { TicketingModule } from "./modules/ticketing/index.js";
import { ClockModule } from "./common/clock.js";
import { HealthModule } from "./modules/health/index.js";
import { IdentityModule } from "./modules/identity/index.js";
import { NotificationsModule } from "./modules/notifications/index.js";
import { OutboxModule } from "./modules/outbox/index.js";
import { PrivacyModule } from "./modules/privacy/index.js";
import { ReportingModule } from "./modules/reporting/index.js";
import { SystemModule } from "./modules/system/index.js";
import { TenancyModule } from "./modules/tenancy/index.js";

@Module({
  imports: [
    ShutdownModule,
    ClockModule,
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        pinoHttp: {
          level: env.LOG_LEVEL,
          genReqId: (req, res) => {
            const header = req.headers["x-request-id"];
            const id = typeof header === "string" && /^[\w-]{8,64}$/.test(header) ? header : randomUUID();
            res.setHeader("x-request-id", id);
            return id;
          },
          // Never log secrets, OTPs or tokens (SECURITY_DESIGN §4).
          redact: [
            "req.headers.authorization",
            "req.headers.cookie",
            'res.headers["set-cookie"]',
            "req.body",
          ],
          autoLogging: { ignore: (req) => req.url?.startsWith("/v1/health") ?? false },
          ...(env.NODE_ENV === "development"
            ? { transport: { target: "pino-pretty", options: { singleLine: true } } }
            : {}),
        },
      }),
    }),
    DatabaseModule,
    CacheModule,
    MonitoringModule,
    LiveModule,
    NotificationsModule,
    OutboxModule,
    AuditModule,
    IdentityModule,
    TenancyModule,
    CatalogModule,
    SchedulingModule,
    BookingModule,
    PaymentsModule,
    WhatsappModule,
    PassesModule,
    TicketingModule,
    OperationsModule,
    CrowdModule,
    PrivacyModule,
    ReportingModule,
    SystemModule,
    CalendarModule,
    AssistantModule,
    PlanningModule,
    HealthModule,
  ],
})
export class AppModule {}
