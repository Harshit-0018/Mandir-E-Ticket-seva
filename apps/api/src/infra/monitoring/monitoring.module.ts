import { Global, Inject, Injectable, Logger, Module } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "../../common/clock.js";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { CACHE_CLIENT } from "../cache/cache.module.js";

const HEARTBEATS = "mds:heartbeats";
const ERRORS = "mds:errors:5xx:";

/** Background jobs and how often each is expected to report (seconds). Used by the status page. */
export const JOBS = {
  outbox: 120,
  schedule: 15 * 60,
  holds: 5 * 60,
  crowd: 5 * 60,
  retention: 2 * 3600,
} as const;
export type JobName = keyof typeof JOBS;

/**
 * Lightweight self-monitoring (M8, ADR-034): background jobs record a heartbeat after each successful
 * run, and server errors are counted per hour. Stored in Valkey with expiry; losing them only blanks
 * the status page for a while. Never throws into the caller.
 */
@Injectable()
export class Monitoring {
  private readonly log = new Logger(Monitoring.name);
  readonly startedAt = new Date();

  constructor(
    @Inject(CACHE_CLIENT) private readonly redis: Redis,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Last heartbeat written per job by this process (writes are spaced by HEARTBEAT_MIN_MS). */
  private readonly lastBeat = new Map<JobName, number>();

  private async safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      if (this.redis.status === "wait") await this.redis.connect().catch(() => undefined);
      return await fn();
    } catch (err) {
      this.log.debug({ err }, "monitoring store unavailable");
      return fallback;
    }
  }

  async beat(job: JobName): Promise<void> {
    // Hosted caches on free plans count commands; a heartbeat per poll is far more than the status page needs.
    const now = Date.now();
    if (now - (this.lastBeat.get(job) ?? 0) < this.env.HEARTBEAT_MIN_MS) return;
    this.lastBeat.set(job, now);
    await this.safe(() => this.redis.hset(HEARTBEATS, job, this.clock.now().toISOString()), 0);
  }

  async heartbeats(): Promise<Partial<Record<JobName, string>>> {
    return this.safe(
      async () => (await this.redis.hgetall(HEARTBEATS)) as Partial<Record<JobName, string>>,
      {},
    );
  }

  /** Counts a 5xx response in the current UTC hour (kept 48 hours). */
  async serverError(): Promise<void> {
    const key = ERRORS + this.clock.now().toISOString().slice(0, 13);
    await this.safe(async () => {
      await this.redis
        .multi()
        .incr(key)
        .expire(key, 48 * 3600)
        .exec();
    }, undefined);
  }

  /** 5xx responses in the last 24 hours. */
  async serverErrorsLast24h(): Promise<number | null> {
    const now = this.clock.now().getTime();
    const keys = Array.from(
      { length: 24 },
      (_, i) => ERRORS + new Date(now - i * 3_600_000).toISOString().slice(0, 13),
    );
    return this.safe(async () => {
      const values = await this.redis.mget(...keys);
      return values.reduce((n, v) => n + Number(v ?? 0), 0);
    }, null);
  }
}

@Global()
@Module({ providers: [Monitoring], exports: [Monitoring] })
export class MonitoringModule {}
