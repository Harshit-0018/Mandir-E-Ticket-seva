import { Shutdown } from "./common/shutdown.js";
import { initErrorReporting } from "./infra/monitoring/error-reporting.js";
import { createApp } from "./app.factory.js";
import { ENV } from "./config/config.module.js";
import type { Env } from "./config/env.js";
import { OutboxWorker } from "./modules/outbox/index.js";
import { ScheduleSweeper } from "./modules/scheduling/index.js";
import { HoldSweeper } from "./modules/booking/index.js";
import { CrowdSweeper } from "./modules/crowd/index.js";
import { RetentionSweeper } from "./modules/identity/index.js";
import { OpsTimers, ReviewIdle } from "./modules/system/index.js";

async function bootstrap(): Promise<void> {
  initErrorReporting("api");
  const app = await createApp();
  const env = app.get<Env>(ENV);
  await app.listen(env.PORT);
  // Keep-awake ping and forecast trigger on free hosting (ADR-058); does nothing unless configured.
  const ops = app.get(OpsTimers);
  app.get(Shutdown).register(ops);
  const idle = app.get(ReviewIdle).window;
  ops.start(idle?.paused);
  if (env.RUN_OUTBOX_WORKER) {
    // Background jobs in-process (single-server deployments, local dev, E2E).
    const worker = app.get(OutboxWorker);
    const sweeper = app.get(ScheduleSweeper);
    const holds = app.get(HoldSweeper);
    worker.start(idle);
    sweeper.start(env.SCHEDULE_SWEEP_MS, idle?.paused);
    holds.start(env.HOLD_SWEEP_MS, idle?.paused);
    const crowd = app.get(CrowdSweeper);
    crowd.start(env.CROWD_SWEEP_MS, idle?.paused);
    const retention = app.get(RetentionSweeper);
    retention.start();
    app.get(Shutdown).register(worker, sweeper, holds, crowd, retention);
  }
}

void bootstrap();
