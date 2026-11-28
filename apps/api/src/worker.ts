/**
 * Worker process: delivers outbox events (emails, later cache invalidation and crowd recompute).
 * Run alongside the API: `node dist/worker.js`. Safe to run several instances (SKIP LOCKED).
 */
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { OutboxWorker } from "./modules/outbox/index.js";

const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
app.enableShutdownHooks();
const worker = app.get(OutboxWorker);
worker.start();

const shutdown = async () => {
  await worker.stop();
  await app.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
