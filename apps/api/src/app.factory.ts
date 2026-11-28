import "reflect-metadata";
import { type INestApplication, StandardSchemaValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from "@nestjs/swagger";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { AppException } from "./common/app-exception.js";
import { ProblemDetailsFilter } from "./common/problem-details.filter.js";
import { ENV } from "./config/config.module.js";
import type { Env } from "./config/env.js";

export const API_PREFIX = "v1";

export interface CreateAppOptions {
  /** Suppress framework logs (tests, OpenAPI emission). */
  silent?: boolean;
}

export async function createApp(options: CreateAppOptions = {}): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    ...(options.silent ? { logger: false } : {}),
  });
  if (!options.silent) app.useLogger(app.get(Logger));

  const env = app.get<Env>(ENV);

  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true });
  app.getHttpAdapter().getInstance().disable("x-powered-by");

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
  app.useGlobalFilters(new ProblemDetailsFilter());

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
    .build();
  return SwaggerModule.createDocument(app, config);
}
