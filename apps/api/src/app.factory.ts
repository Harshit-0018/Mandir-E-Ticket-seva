import "reflect-metadata";
import { type INestApplication, StandardSchemaValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { toNodeHandler } from "better-auth/node";
import { Shutdown } from "./common/shutdown.js";
import { ReviewIdle } from "./modules/system/index.js";
import express from "express";
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from "@nestjs/swagger";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { AppException } from "./common/app-exception.js";
import { originCheck } from "./common/origin-check.js";
import { rateLimit, securityHeaders } from "./common/rate-limit.js";
import { ProblemDetailsFilter } from "./common/problem-details.filter.js";
import { bookingIngress } from "./modules/booking/http/booking-ingress.js";
import { ENV } from "./config/config.module.js";
import { CACHE_CLIENT } from "./infra/cache/cache.module.js";
import { Monitoring } from "./infra/monitoring/monitoring.module.js";
import type { Env } from "./config/env.js";
import { AUTH, AUTH_BASE_PATH, type Auth, CLIENT_IP_HEADER } from "./modules/identity/index.js";
import type { Redis } from "ioredis";

export const API_PREFIX = "v1";

export interface CreateAppOptions {
  /** Suppress framework logs (tests, OpenAPI emission). */
  silent?: boolean;
}

export async function createApp(options: CreateAppOptions = {}): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    // Body parsing is registered manually below so Better Auth can read raw requests first.
    bodyParser: false,
    ...(options.silent ? { logger: false } : {}),
  });
  if (!options.silent) app.useLogger(app.get(Logger));

  const env = app.get<Env>(ENV);

  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    exposedHeaders: ["Idempotent-Replayed", "Retry-After", "set-auth-token"],
  });
  const server = app.getHttpAdapter().getInstance() as express.Express;
  server.disable("x-powered-by");
  server.set("trust proxy", 1);

  server.use(securityHeaders(`/${API_PREFIX}/docs`));
  server.use(originCheck(env.CORS_ORIGINS, [`/${API_PREFIX}/payments/app-callback`]));
  const shutdown = app.get(Shutdown);
  server.use(shutdown.gate);
  app.useGlobalInterceptors(shutdown);
  for (const path of ["holds", "bookings"]) {
    server.post(`/${API_PREFIX}/${path}`, bookingIngress(Math.max(64, env.DB_POOL_MAX * 12)));
  }
  if (env.API_RATE_LIMIT) {
    server.use(
      rateLimit(app.get<Redis>(CACHE_CLIENT), {
        readsPerMinute: env.API_READS_PER_MINUTE,
        writesPerMinute: env.API_WRITES_PER_MINUTE,
        skip: (path) => path.startsWith(`/${API_PREFIX}/health/`),
      }),
    );
  }
  // Rate limiting keys on the real client IP. `trust proxy` = 1 trusts exactly one proxy hop (Caddy/ALB),
  // so req.ip cannot be spoofed with a forged X-Forwarded-For chain.
  server.use((req: express.Request, _res: express.Response, next: express.NextFunction) => {
    req.headers[CLIENT_IP_HEADER] = req.ip ?? "unknown";
    next();
  });
  // Better Auth handles /v1/auth/* itself (OTP send/verify, session, sign-out) — ADR-011.
  server.use(app.get(ReviewIdle).traffic);
  server.all(`${AUTH_BASE_PATH}/*splat`, toNodeHandler(app.get<Auth>(AUTH)));
  // Razorpay webhooks are verified over the exact bytes received (ADR-047), so that route keeps the raw body.
  server.use(`/${API_PREFIX}/payments/webhook`, express.raw({ type: "*/*", limit: "100kb" }));
  // Meta signs WhatsApp webhooks over the exact bytes too (ADR-048).
  server.use(`/${API_PREFIX}/whatsapp/webhook`, express.raw({ type: "*/*", limit: "1mb" }));
  server.use(express.json({ limit: "100kb" }));
  server.use(express.urlencoded({ extended: false, limit: "100kb" }));

  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) =>
        new AppException(
          "VALIDATION_FAILED",
          400,
          "Request validation failed",
          undefined,
          issues.map((i) => ({
            path: (i.path ?? []).map((p) => (typeof p === "object" ? String(p.key) : String(p))).join("."),
            message: i.message,
          })),
        ),
    }),
  );
  const monitoring = app.get(Monitoring);
  app.useGlobalFilters(new ProblemDetailsFilter(() => void monitoring.serverError()));

  if (env.OPENAPI_UI && env.NODE_ENV !== "production") {
    SwaggerModule.setup(`${API_PREFIX}/docs`, app, () => buildOpenApiDocument(app), {
      jsonDocumentUrl: `${API_PREFIX}/openapi.json`,
    });
  }

  return app;
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle("Mandir Darshan Seva API")
    .setDescription(
      "Core REST API. Errors use RFC 9457 application/problem+json with a stable `code`. " +
        "Crowd values are always wrapped with provenance (dataClass, asOf, sourceIds).",
    )
    .setVersion("1.0.0")
    .addCookieAuth("mds.session_token")
    .build();
  return SwaggerModule.createDocument(app, config);
}
