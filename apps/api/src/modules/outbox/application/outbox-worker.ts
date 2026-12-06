import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import { OutboxDispatcher } from "./outbox.js";

/** Polling loop used by the worker process (src/worker.ts). Not started inside the API process. */
@Injectable()
export class OutboxWorker {
  private readonly logger = new Logger(OutboxWorker.name);
  private running = false;
  private stopped: Promise<void> = Promise.resolve();

  constructor(
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(ENV) private readonly env: Env,
    @Inject(Monitoring) private readonly monitoring: Monitoring,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.stopped = this.loop();
    this.logger.log(`Outbox worker started (poll ${this.env.OUTBOX_POLL_MS} ms)`);
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.stopped;
  }

  private async loop(): Promise<void> {
    while (this.running) {
      let processed = 0;
      try {
        processed = await this.dispatcher.runOnce();
        await this.monitoring.beat("outbox");
      } catch (err) {
        this.logger.error({ err }, "Outbox dispatch cycle failed");
        reportError(err, { job: "outbox" });
      }
      if (processed === 0) await new Promise((r) => setTimeout(r, this.env.OUTBOX_POLL_MS));
    }
  }
}
