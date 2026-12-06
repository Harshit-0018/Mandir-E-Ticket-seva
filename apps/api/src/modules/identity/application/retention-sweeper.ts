import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Clock } from "../../../common/clock.js";
import { Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import { UserLifecycleService } from "./user-lifecycle.service.js";

/** Hourly removal of expired sign-in data (sessions, codes, attempt counters). Runs in the worker. */
@Injectable()
export class RetentionSweeper {
  private readonly log = new Logger(RetentionSweeper.name);
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<unknown> | null = null;

  constructor(
    @Inject(UserLifecycleService) private readonly users: UserLifecycleService,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(Monitoring) private readonly monitoring: Monitoring,
  ) {}

  start(intervalMs = 3_600_000): void {
    if (this.timer) return;
    const tick = () => {
      if (this.running) return;
      this.running = this.runOnce()
        .catch((err: unknown) => {
          this.log.error({ err }, "Retention sweep failed");
          reportError(err, { job: "retention" });
        })
        .finally(() => (this.running = null));
    };
    tick();
    this.timer = setInterval(tick, intervalMs);
    this.timer.unref();
  }

  async runOnce(): Promise<void> {
    const removed = await this.users.purgeExpired(this.clock.now());
    if (removed.sessions + removed.codes + removed.counters > 0)
      this.log.log(removed, "Expired sign-in data removed");
    await this.monitoring.beat("retention");
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }
}
