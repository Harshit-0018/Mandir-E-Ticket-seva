import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { PATTERN_WEEKS } from "@mds/contracts";
import { gte, sql } from "drizzle-orm";
import { Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { crowdSnapshots } from "../infra/schema.js";
import { CrowdWatchService } from "./crowd-watch.service.js";
import { AlertService } from "./alert.service.js";
import { InsightsService } from "./insights.service.js";
import { SimulatorService } from "./simulator.service.js";

const HOUR = 3_600_000;
/** Festival and forecast warnings are re-evaluated this often (the forecast itself changes hourly). */
const PLANNED_EVERY = 10 * 60_000;

/**
 * Crowd jobs in the worker: live demo simulation and live crowd alerts (every run), festival and forecast
 * warnings (every 10 minutes), and hourly the monthly partitions ahead and the
 * weekday × hour patterns of every temple with recent snapshots.
 */
@Injectable()
export class CrowdSweeper {
  private readonly log = new Logger(CrowdSweeper.name);
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<unknown> | null = null;
  private lastHourly = 0;
  private lastPlanned = 0;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(SimulatorService) private readonly simulator: SimulatorService,
    @Inject(InsightsService) private readonly insights: InsightsService,
    @Inject(Monitoring) private readonly monitoring: Monitoring,
    @Inject(AlertService) private readonly alerts: AlertService,
    @Inject(CrowdWatchService) private readonly watches: CrowdWatchService,
  ) {}

  start(intervalMs = 60_000, paused: () => boolean = () => false): void {
    if (this.timer) return;
    const tick = () => {
      if (this.running || paused()) return;
      this.running = this.runOnce()
        .catch((err: unknown) => {
          this.log.error({ err }, "Crowd sweep failed");
          reportError(err, { job: "crowd" });
        })
        .finally(() => (this.running = null));
    };
    tick();
    this.timer = setInterval(tick, intervalMs);
    this.timer.unref();
  }

  async runOnce(): Promise<void> {
    await this.simulator.tick();
    await this.alerts.sweepLive();
    await this.watches.sweep();
    const now = this.clock.now();
    if (now.getTime() - this.lastPlanned >= PLANNED_EVERY) {
      this.lastPlanned = now.getTime();
      await this.alerts.sweepPlanned();
    }
    await this.monitoring.beat("crowd");
    if (now.getTime() - this.lastHourly < HOUR) return;
    this.lastHourly = now.getTime();
    await this.ensurePartitions(now);
    await this.rebuildPatterns(now);
  }

  /** Current month and the next two. */
  async ensurePartitions(now: Date): Promise<void> {
    for (let i = 0; i < 3; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
      await this.db.execute(
        sql`select crowd_observations_ensure_partition(${d.toISOString().slice(0, 10)}::date)`,
      );
    }
  }

  async rebuildPatterns(now: Date): Promise<number> {
    const rows = await this.db
      .selectDistinct({ templeId: crowdSnapshots.templeId })
      .from(crowdSnapshots)
      .where(gte(crowdSnapshots.asOf, new Date(now.getTime() - PATTERN_WEEKS * 7 * 24 * HOUR)));
    for (const r of rows) await this.insights.rebuild(r.templeId);
    return rows.length;
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }
}
