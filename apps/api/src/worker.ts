/**
 * Worker process: delivers outbox events (emails, cache revalidation) and rolls slot windows forward.
 * Run alongside the API: `node dist/worker.js`. Safe to run several instances (SKIP LOCKED).
 */
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { ENV } from "./config/config.module.js";
import type { Env } from "./config/env.js";
import { OutboxWorker } from "./modules/outbox/index.js";
import { ScheduleSweeper } from "./modules/scheduling/index.js";

const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
app.enableShutdownHooks();
const worker = app.get(OutboxWorker);
const sweeper = app.get(ScheduleSweeper);
worker.start();
sweeper.start(app.get<Env>(ENV).SCHEDULE_SWEEP_MS);

const shutdown = async () => {
  await Promise.all([worker.stop(), sweeper.stop()]);
  await app.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
