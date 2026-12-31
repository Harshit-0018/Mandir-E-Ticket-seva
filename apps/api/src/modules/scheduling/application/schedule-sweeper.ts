import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import { ScheduleService } from "./schedule.service.js";

/** Periodically extends slot windows (daily roll-forward). Runs in the worker process. */
@Injectable()
export class ScheduleSweeper {
  private readonly log = new Logger(ScheduleSweeper.name);
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<unknown> | null = null;

  constructor(
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
    @Inject(Monitoring) private readonly monitoring: Monitoring,
  ) {}

  start(intervalMs = 5 * 60_000, paused: () => boolean = () => false): void {
    if (this.timer) return;
    const tick = () => {
      if (this.running || paused()) return;
      this.running = this.schedule
        .sweep()
        .then(() => this.monitoring.beat("schedule"))
        .catch((err: unknown) => {
          this.log.error({ err }, "Schedule sweep failed");
          reportError(err, { job: "schedule" });
        })
        .finally(() => (this.running = null));
    };
    tick();
    this.timer = setInterval(tick, intervalMs);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }
}
