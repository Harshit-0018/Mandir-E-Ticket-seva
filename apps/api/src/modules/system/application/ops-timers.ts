import { Inject, Injectable, Logger } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { Clock } from "../../../common/clock.js";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";

const TEN_MINUTES = 600_000;
const HOUR = 3_600_000;

/** Whether a forecast run should be started: the last one is over an hour old and none was asked for lately. */
export function forecastDue(lastRun: Date | null, lastAsked: Date | null, now: Date): boolean {
  if (lastAsked && now.getTime() - lastAsked.getTime() < 50 * 60_000) return false;
  return !lastRun || now.getTime() - lastRun.getTime() > HOUR;
}

/**
 * Free-hosting housekeeping (ADR-058), every 10 minutes:
 * - keep-awake: a request to the API's own public address, so Render's free plan does not stop it after
 *   15 idle minutes (which also stops notifications and crowd jobs). GitHub's scheduled ping was skipped
 *   for hours at a time.
 * - forecast: when a GitHub token is configured, start the crowd-forecast workflow if the last forecast is
 *   over an hour old (GitHub's own hourly schedule ran only once or twice a day).
 */
@Injectable()
export class OpsTimers {
  private readonly log = new Logger(OpsTimers.name);
  private initial?: NodeJS.Timeout;
  private running: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;
  private lastAsked: Date | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  get keepAwakeUrl(): string | null {
    if (!this.env.KEEP_AWAKE || this.env.NODE_ENV !== "production") return null;
    return this.env.KEEP_AWAKE_URL ?? this.env.RENDER_EXTERNAL_URL ?? null;
  }

  start(paused: () => boolean = () => false): void {
    if (this.timer || (!this.keepAwakeUrl && !this.env.FORECAST_DISPATCH_TOKEN)) return;
    const tick = () => {
      this.running ??= (paused() ? this.ping() : this.runOnce()).finally(() => {
        this.running = null;
      });
    };
    this.initial = setTimeout(tick, 30_000).unref();
    this.timer = setInterval(tick, TEN_MINUTES);
    this.timer.unref();
  }

  async runOnce(): Promise<void> {
    await Promise.all([this.ping(), this.forecast()]);
  }

  private async ping(): Promise<void> {
    const url = this.keepAwakeUrl;
    if (!url) return;
    try {
      await fetch(`${url.replace(/\/$/, "")}/v1/health/live`, { signal: AbortSignal.timeout(15_000) });
    } catch (err) {
      this.log.warn({ err }, "Keep-awake ping failed");
    }
  }

  private async forecast(): Promise<void> {
    const token = this.env.FORECAST_DISPATCH_TOKEN;
    if (!token) return;
    try {
      const [row] = await this.db.execute<{ at: Date | string | null }>(
        sql`select max(finished_at) as at from crowd_model_runs`,
      );
      const now = this.clock.now();
      const last = row?.at ? new Date(row.at) : null;
      if (!forecastDue(last, this.lastAsked, now)) return;
      this.lastAsked = now;
      const res = await fetch(
        `https://api.github.com/repos/${this.env.FORECAST_DISPATCH_REPO}/actions/workflows/forecast.yml/dispatches`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            accept: "application/vnd.github+json",
            "x-github-api-version": "2022-11-28",
            "user-agent": "mandir-darshan-seva-api",
          },
          body: JSON.stringify({ ref: "main" }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!res.ok) this.log.warn(`Forecast workflow could not be started: HTTP ${res.status}`);
    } catch (err) {
      this.log.warn({ err }, "Forecast trigger failed");
    }
  }

  async stop(): Promise<void> {
    clearTimeout(this.initial);
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }
}
