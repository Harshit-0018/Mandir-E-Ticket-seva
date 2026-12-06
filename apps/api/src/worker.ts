/**
 * Worker process: delivers outbox events (emails, cache revalidation), rolls slot windows forward,
 * releases expired booking holds, and runs crowd jobs (demo simulation, partitions, hourly patterns).
 * Run alongside the API: `node dist/worker.js`. Safe to run several instances (SKIP LOCKED).
 */
import "reflect-metadata";
import { initErrorReporting } from "./infra/monitoring/error-reporting.js";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { ENV } from "./config/config.module.js";
import type { Env } from "./config/env.js";
import { OutboxWorker } from "./modules/outbox/index.js";
import { ScheduleSweeper } from "./modules/scheduling/index.js";
import { HoldSweeper } from "./modules/booking/index.js";
import { CrowdSweeper } from "./modules/crowd/index.js";
import { RetentionSweeper } from "./modules/identity/index.js";

initErrorReporting("worker");
const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
app.enableShutdownHooks();
const worker = app.get(OutboxWorker);
const sweeper = app.get(ScheduleSweeper);
worker.start();
const holds = app.get(HoldSweeper);
sweeper.start(app.get<Env>(ENV).SCHEDULE_SWEEP_MS);
holds.start(app.get<Env>(ENV).HOLD_SWEEP_MS);
const crowd = app.get(CrowdSweeper);
crowd.start(app.get<Env>(ENV).CROWD_SWEEP_MS);
const retention = app.get(RetentionSweeper);
retention.start();

const shutdown = async () => {
  await Promise.all([worker.stop(), sweeper.stop(), holds.stop(), crowd.stop(), retention.stop()]);
  await app.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
