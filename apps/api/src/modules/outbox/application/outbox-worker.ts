import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import { OutboxDispatcher } from "./outbox.js";

export function idleDelay(base: number, empty: number): number {
  return Math.min(Math.max(10000, base), base * 2 ** Math.min(6, Math.max(0, empty - 1)));
}
@Injectable()
export class OutboxWorker {
  private readonly logger = new Logger(OutboxWorker.name);
  private wake?: () => void;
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
    this.wake?.();
    await this.stopped;
  }

  private async loop(): Promise<void> {
    let empty = 0;
    while (this.running) {
      let processed = 0;
      try {
        const started = performance.now();
        processed = await this.dispatcher.runOnce(12);
        const elapsed = Math.round(performance.now() - started);
        if (elapsed >= 15000) this.logger.warn(`Slow dispatch cycle: ${processed} events in ${elapsed} ms`);
        await this.monitoring.beat("outbox");
      } catch {
        this.logger.error("Outbox dispatch cycle failed");
        reportError(new Error("Outbox dispatch cycle failed"), { job: "outbox" });
      }
      if (processed > 0) empty = 0;
      else if (this.running)
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, idleDelay(this.env.OUTBOX_POLL_MS, ++empty));
          this.wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
    }
  }
}
