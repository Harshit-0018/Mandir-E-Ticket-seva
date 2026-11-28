import { createApp } from "./app.factory.js";
import { ENV } from "./config/config.module.js";
import type { Env } from "./config/env.js";
import { OutboxWorker } from "./modules/outbox/index.js";

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const env = app.get<Env>(ENV);
  await app.listen(env.PORT);
  if (env.RUN_OUTBOX_WORKER) {
    const worker = app.get(OutboxWorker);
    worker.start();
    const stop = () => void worker.stop();
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
  }
}

void bootstrap();
