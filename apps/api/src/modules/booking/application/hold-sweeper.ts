import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Clock } from "../../../common/clock.js";
import { Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import { BookingService } from "./booking.service.js";
import { IdempotencyService } from "./idempotency.service.js";
import { WaitlistService } from "./waitlist.service.js";

/**
 * Releases expired holds, offers freed places to the waitlist, marks no-shows, queues darshan reminders and
 * purges old idempotency keys. Runs in the worker process.
 */
@Injectable()
export class HoldSweeper {
  private readonly log = new Logger(HoldSweeper.name);
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<unknown> | null = null;
  private lastPurge = 0;
  private lastNoShow = 0;
  private lastReminder = 0;

  constructor(
    @Inject(BookingService) private readonly booking: BookingService,
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(Monitoring) private readonly monitoring: Monitoring,
    @Inject(WaitlistService) private readonly waitlist: WaitlistService,
  ) {}

  start(intervalMs = 15_000, paused: () => boolean = () => false): void {
    if (this.timer) return;
    const tick = () => {
      if (this.running || paused()) return;
      this.running = this.runOnce()
        .catch((err: unknown) => {
          this.log.error({ err }, "Hold sweep failed");
          reportError(err, { job: "holds" });
        })
        .finally(() => (this.running = null));
    };
    tick();
    this.timer = setInterval(tick, intervalMs);
    this.timer.unref();
  }

  async runOnce(): Promise<void> {
    await this.booking.sweepExpiredHolds();
    await this.waitlist.processOnce();
    const now = this.clock.now().getTime();
    if (now - this.lastNoShow > 300_000) {
      this.lastNoShow = now;
      await this.booking.markNoShows();
    }
    if (now - this.lastReminder > 300_000) {
      this.lastReminder = now;
      await this.booking.queueReminders();
    }
    if (now - this.lastPurge > 3_600_000) {
      this.lastPurge = now;
      await this.idempotency.purge(this.clock.now());
    }
    await this.monitoring.beat("holds");
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }
}
