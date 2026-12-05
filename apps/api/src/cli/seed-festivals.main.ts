/**
 * Usage: DATABASE_URL=... node dist/cli/seed-festivals.main.js
 * Loads the researched festival calendar for 2026–2028 (idempotent; ADR-039).
 */
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module.js";
import { FestivalService } from "../modules/calendar/index.js";

const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] });
try {
  const n = await app.get(FestivalService).load();
  console.warn(`Festival calendar loaded: ${n} dates.`);
} finally {
  await app.close();
}
