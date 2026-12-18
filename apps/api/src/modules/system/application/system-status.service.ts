import { TenantScopeInterceptor } from "../../../infra/database/tenant-scope.interceptor.js";
import { Inject, Injectable } from "@nestjs/common";
import type { SystemStatus } from "@mds/contracts";
import type { Redis } from "ioredis";
import { sql } from "drizzle-orm";
import { Clock } from "../../../common/clock.js";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { CACHE_CLIENT } from "../../../infra/cache/cache.module.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { JOBS, type JobName, Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import { AiService } from "../../assistant/index.js";
import { OutboxAdmin } from "../../outbox/index.js";

/** The forecaster is scheduled hourly; GitHub may delay scheduled runs, so LATE means three missed hours. */
const FORECAST_EVERY_SECONDS = 3600;

async function timed<T>(
  fn: () => Promise<T>,
): Promise<{ ok: boolean; latencyMs: number | null; detail: string | null; value?: T }> {
  const start = performance.now();
  try {
    const value = await fn();
    return { ok: true, latencyMs: Math.round(performance.now() - start), detail: null, value };
  } catch (err) {
    return {
      ok: false,
      latencyMs: null,
      detail: err instanceof Error ? err.message.slice(0, 200) : "unavailable",
    };
  }
}

/**
 * Read-only operations snapshot for platform staff (M8, ADR-034): dependency checks, background-job
 * heartbeats, outbox backlog, recent server errors and a few aggregate counts. Reads across modules
 * as a read model, like reporting; never writes.
 */
@Injectable()
export class SystemStatusService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(CACHE_CLIENT) private readonly redis: Redis,
    @Inject(Monitoring) private readonly monitoring: Monitoring,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
    @Inject(TenantScopeInterceptor) private readonly tenants: TenantScopeInterceptor,
    @Inject(OutboxAdmin) private readonly outbox: OutboxAdmin,
    @Inject(AiService) private readonly ai: AiService,
  ) {}

  async status(): Promise<SystemStatus> {
    const now = this.clock.now();
    const [database, postgis, cache] = await Promise.all([
      timed(() => this.db.execute(sql`select 1`)),
      timed(
        async () =>
          (await this.db.execute<{ v: string }>(sql`select postgis_lib_version() as v`))[0]?.v ?? "",
      ),
      timed(async () => {
        if (this.redis.status === "wait") await this.redis.connect();
        return this.redis.ping();
      }),
    ]);
    const [beats, errors] = await Promise.all([
      this.monitoring.heartbeats(),
      this.monitoring.serverErrorsLast24h(),
    ]);

    const counts = database.ok
      ? (
          await this.db.execute<{
            pending: number;
            failed: number;
            oldest: number | null;
            temples: number;
            accounts: number;
            next7: number;
            last24: number;
            forecast: string | null;
          }>(sql`
            select
              (select count(*) from outbox where dispatched_at is null and failed_at is null)::int as pending,
              (select count(*) from outbox where failed_at is not null)::int as failed,
              (select extract(epoch from (now() - min(created_at)))::int from outbox
                where dispatched_at is null and failed_at is null) as oldest,
              (select count(*) from temple_profiles p join temples t on t.id = p.temple_id
                where t.status = 'ACTIVE')::int as temples,
              (select count(*) from users where deleted_at is null)::int as accounts,
              (select count(*) from bookings b join slots s on s.id = b.slot_id
                where b.status = 'CONFIRMED' and s.starts_at between now() and now() + interval '7 days')::int as next7,
              (select count(*) from bookings where created_at > now() - interval '1 day')::int as last24,
              (select to_char(max(finished_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
                 from crowd_model_runs) as forecast`)
        )[0]
      : undefined;

    const jobs: SystemStatus["jobs"] = (Object.keys(JOBS) as JobName[]).map((name) => {
      const last = beats[name] ?? null;
      const age = last ? (now.getTime() - Date.parse(last)) / 1000 : null;
      return {
        name,
        lastRunAt: last,
        expectedEverySeconds: JOBS[name],
        status: (age === null ? "NEVER" : age > JOBS[name] * 2 ? "LATE" : "OK") as "OK" | "LATE" | "NEVER",
      };
    });
    // The forecaster runs outside the API (GitHub Actions, ADR-042): its heartbeat is its last stored run.
    const forecastAt = counts?.forecast ?? null;
    const forecastAge = forecastAt ? (now.getTime() - Date.parse(forecastAt)) / 1000 : null;
    jobs.push({
      name: "forecast",
      lastRunAt: forecastAt,
      expectedEverySeconds: FORECAST_EVERY_SECONDS,
      status: forecastAge === null ? "NEVER" : forecastAge > FORECAST_EVERY_SECONDS * 3 ? "LATE" : "OK",
    });

    const strip = ({
      value: _v,
      ...c
    }: {
      ok: boolean;
      latencyMs: number | null;
      detail: string | null;
      value?: unknown;
    }) => c;
    return {
      naradAi: await this.ai.status(),
      version: this.env.APP_VERSION,
      environment: this.env.NODE_ENV,
      startedAt: this.monitoring.startedAt.toISOString(),
      checkedAt: now.toISOString(),
      uptimeSeconds: Math.round((now.getTime() - this.monitoring.startedAt.getTime()) / 1000),
      checks: {
        database: strip(database),
        postgis: {
          ...strip(postgis),
          detail: postgis.ok ? `PostGIS ${String(postgis.value)}` : postgis.detail,
        },
        cache: strip(cache),
        tenantIsolation: (await this.tenants.active())
          ? { ok: true, latencyMs: null, detail: "Row-level security active" }
          : {
              ok: false,
              latencyMs: null,
              detail: "Row-level security inactive: database role mds_tenant missing",
            },
      },
      jobs,
      outbox: {
        pending: counts?.pending ?? 0,
        failed: counts?.failed ?? 0,
        oldestPendingSeconds: counts?.oldest ?? null,
        failures: counts && counts.failed > 0 ? await this.outbox.failures() : [],
      },
      serverErrorsLast24h: errors,
      totals: {
        publishedTemples: counts?.temples ?? 0,
        accounts: counts?.accounts ?? 0,
        bookingsNext7Days: counts?.next7 ?? 0,
        bookingsLast24h: counts?.last24 ?? 0,
      },
    };
  }
}
