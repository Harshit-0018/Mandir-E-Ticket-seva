import { Inject, Injectable } from "@nestjs/common";
import {
  type CrowdForecast,
  type DataClass,
  DEFAULT_ALERT_WAIT_MINUTES,
  FORECAST_HORIZON_DAYS,
  FORECAST_METHOD,
  type FestivalRef,
  type ForecastCell,
  type ModelRun,
  type ModelRunList,
  type ModelSummary,
  vigilanceForWait,
} from "@mds/contracts";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { FestivalService } from "../../calendar/index.js";
import { addDays, istToday } from "../../scheduling/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { crowdForecasts, crowdModelRuns } from "../infra/schema.js";
import { CrowdSettingsService } from "./crowd-settings.service.js";

type RunRow = typeof crowdModelRuns.$inferSelect;

/** The forecaster runs hourly; a forecast older than this is shown as stale. */
export const FORECAST_STALE_MS = 6 * 3_600_000;

export interface FestivalOccurrence extends FestivalRef {
  startsOn: string;
  endsOn: string;
  busy: boolean;
}

/**
 * Read side of the crowd forecasts that the Python forecaster writes (ADR-018, ADR-042). The API never
 * predicts on the request path: it reads the latest stored forecast and labels it FORECAST (or SIMULATED).
 */
@Injectable()
export class ForecastService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(CrowdSettingsService) private readonly settings: CrowdSettingsService,
    @Inject(FestivalService) private readonly festivals: FestivalService,
  ) {}

  /** Festivals that matter for this temple's crowd between two IST dates (inclusive). */
  async festivalsFor(templeId: string, from: string, to: string): Promise<FestivalOccurrence[]> {
    const [t] = await this.db.select({ slug: temples.slug }).from(temples).where(eq(temples.id, templeId));
    if (!t) return [];
    return this.festivals.occurrencesFor(t.slug, from, to);
  }

  /** The forecast from the current hour (IST) onwards, with the model's accuracy. */
  async forecast(templeId: string): Promise<CrowdForecast> {
    const now = this.clock.now();
    const today = istToday(now);
    const hourNow = istHour(now);
    const [rows, lastOk, s] = await Promise.all([
      this.db
        .select()
        .from(crowdForecasts)
        .where(
          and(
            eq(crowdForecasts.templeId, templeId),
            gte(crowdForecasts.localDate, today),
            lte(crowdForecasts.localDate, addDays(today, FORECAST_HORIZON_DAYS)),
          ),
        )
        .orderBy(asc(crowdForecasts.localDate), asc(crowdForecasts.hour)),
      this.lastRun(templeId, "OK"),
      this.settings.get(templeId),
    ]);
    const future = rows.filter((r) => r.localDate > today || r.hour >= hourNow);
    if (!future.length || !lastOk) return { forecast: null, model: lastOk ? summary(lastOk) : null };

    const last = future[future.length - 1]!.localDate;
    const occ = await this.festivalsFor(templeId, today, last);
    const refByKey = new Map(occ.map((f) => [f.key, ref(f)]));
    const thresholds = s.alertWaitMinutes ?? DEFAULT_ALERT_WAIT_MINUTES;
    const cells: ForecastCell[] = future.map((r) => ({
      date: r.localDate,
      hour: r.hour,
      p50: round1(r.p50),
      lo: round1(r.lo),
      hi: round1(r.hi),
      vigilance: vigilanceForWait(r.p50, thresholds),
      festival: r.festivalKey ? (refByKey.get(r.festivalKey) ?? null) : null,
    }));
    const dataClass: DataClass = future.some((r) => r.dataClass === "SIMULATED") ? "SIMULATED" : "FORECAST";
    return {
      forecast: {
        value: { unit: "WAIT_MINUTES", horizonDays: FORECAST_HORIZON_DAYS, cells },
        dataClass,
        asOf: lastOk.finishedAt.toISOString(),
        sourceIds: [...new Set(future.flatMap((r) => r.sourceIds))].sort(),
        confidence: forecastConfidence(lastOk),
        sampleSize: lastOk.trainingPoints,
        method: FORECAST_METHOD,
        stale: now.getTime() - lastOk.finishedAt.getTime() > FORECAST_STALE_MS,
      },
      model: summary(lastOk),
    };
  }

  /** Stored forecast rows for a day (IST), for recommendations and alerts. */
  async day(templeId: string, date: string) {
    return this.db
      .select()
      .from(crowdForecasts)
      .where(and(eq(crowdForecasts.templeId, templeId), eq(crowdForecasts.localDate, date)))
      .orderBy(asc(crowdForecasts.hour));
  }

  /** Stored forecast rows between two IST dates (inclusive). */
  async range(templeId: string, from: string, to: string) {
    return this.db
      .select()
      .from(crowdForecasts)
      .where(
        and(
          eq(crowdForecasts.templeId, templeId),
          gte(crowdForecasts.localDate, from),
          lte(crowdForecasts.localDate, to),
        ),
      )
      .orderBy(asc(crowdForecasts.localDate), asc(crowdForecasts.hour));
  }

  async runs(templeId: string, limit = 30): Promise<ModelRunList> {
    const rows = await this.db
      .select()
      .from(crowdModelRuns)
      .where(eq(crowdModelRuns.templeId, templeId))
      .orderBy(desc(crowdModelRuns.finishedAt))
      .limit(limit);
    return { items: rows.map(runDto) };
  }

  async lastRun(templeId: string, status?: "OK"): Promise<RunRow | null> {
    const [r] = await this.db
      .select()
      .from(crowdModelRuns)
      .where(
        and(eq(crowdModelRuns.templeId, templeId), status ? eq(crowdModelRuns.status, status) : undefined),
      )
      .orderBy(desc(crowdModelRuns.finishedAt))
      .limit(1);
    return r ?? null;
  }

  /** Platform-wide: when the forecaster last finished, for the system status page. */
  async lastFinishedAt(): Promise<Date | null> {
    const [r] = await this.db
      .select({ at: crowdModelRuns.finishedAt })
      .from(crowdModelRuns)
      .orderBy(desc(crowdModelRuns.finishedAt))
      .limit(1);
    return r?.at ?? null;
  }
}

/** Hour of the day in IST. */
export function istHour(at: Date): number {
  return new Date(at.getTime() + 330 * 60_000).getUTCHours();
}

/** The instant an IST day ends (next midnight IST). */
export function istDayEnd(date: string): Date {
  return new Date(Date.parse(`${date}T00:00:00+05:30`) + 86_400_000);
}

export function ref(f: FestivalOccurrence): FestivalRef {
  return { key: f.key, names: f.names, templeFestival: f.templeFestival };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * How far to trust the forecast: the held-out interval coverage (0.8 is on target), scaled down while the
 * model has seen fewer than four weeks. 0.5 when there was too little history to back-test.
 */
export function forecastConfidence(r: Pick<RunRow, "intervalCoverage" | "trainingWeeks">): number {
  const base = r.intervalCoverage ?? 0.5;
  const c = base * Math.min(1, Math.max(r.trainingWeeks, 1) / 4);
  return Math.round(Math.min(0.95, Math.max(0.1, c)) * 100) / 100;
}

function summary(r: RunRow): ModelSummary {
  return {
    version: r.modelVersion,
    ranAt: r.finishedAt.toISOString(),
    trainingWeeks: r.trainingWeeks,
    trainingPoints: r.trainingPoints,
    maeMinutes: r.maeMinutes === null ? null : round1(r.maeMinutes),
    intervalCoverage: r.intervalCoverage === null ? null : Math.round(r.intervalCoverage * 100) / 100,
    festivalDaysSeen: r.festivalDaysSeen,
  };
}

function runDto(r: RunRow): ModelRun {
  return {
    ...summary(r),
    id: r.id,
    status: r.status as ModelRun["status"],
    dataClass: (r.dataClass as DataClass | null) ?? null,
    note: r.note,
    bias: r.bias === null ? null : round1(r.bias),
  };
}
