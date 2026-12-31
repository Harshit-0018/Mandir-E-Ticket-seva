import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import { OutboxDispatcher, OutboxWriter } from "./outbox.js";

export function idleDelay(base: number, empty: number): number {
  return empty <= 1 || base < 1000 ? base : Math.min(Math.max(10000, base), base * 2);
}
@Injectable()
export class OutboxWorker {
  private readonly logger = new Logger(OutboxWorker.name);
  private wake?: () => void;
  private running = false;
  private hint: ReturnType<typeof setTimeout> | undefined;
  private hinted = false;
  private stopped: Promise<void> = Promise.resolve();

  constructor(
    @Inject(OutboxWriter) private readonly writer: OutboxWriter,
    @Inject(OutboxDispatcher) private readonly dispatcher: OutboxDispatcher,
    @Inject(ENV) private readonly env: Env,
    @Inject(Monitoring) private readonly monitoring: Monitoring,
  ) {}

  start(idle?: { poll(): Promise<boolean>; wake(): void }): void {
    if (this.running) return;
    this.running = true;
    this.writer.onEnqueue(() => {
      idle?.wake();
      if (this.hint) return;
      this.hint = setTimeout(() => {
        this.hint = undefined;
        this.hinted = true;
        this.wake?.();
      }, 50);
    });
    this.stopped = this.loop(idle);
    this.logger.log(`Outbox worker started (poll ${this.env.OUTBOX_POLL_MS} ms)`);
  }

  async stop(): Promise<void> {
    this.running = false;
    this.writer.onEnqueue(undefined);
    clearTimeout(this.hint);
    this.hint = undefined;
    this.wake?.();
    await this.stopped;
  }

  private async loop(idle?: { poll(): Promise<boolean> }): Promise<void> {
    let empty = 0;
    while (this.running) {
      const hinted = this.hinted;
      this.hinted = false;
      let processed = 0;
      try {
        if (!idle || (await idle.poll())) {
          if (!this.running) break;
          const started = performance.now();
          processed = await this.dispatcher.runOnce(12);
          const elapsed = Math.round(performance.now() - started);
          if (elapsed >= 15000) this.logger.warn(`Slow dispatch cycle: ${processed} events in ${elapsed} ms`);
          await this.monitoring.beat("outbox");
        }
      } catch {
        this.logger.error("Outbox dispatch cycle failed");
        reportError(new Error("Outbox dispatch cycle failed"), { job: "outbox" });
      }
      if (processed > 0 || this.hinted) empty = 0;
      else if (this.running) {
        // A hint may have raced the commit. Check again shortly, then resume normal polling.
        const delay = hinted ? 150 : idleDelay(this.env.OUTBOX_POLL_MS, ++empty);
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, delay);
          this.wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        this.wake = undefined;
      }
    }
  }
}
