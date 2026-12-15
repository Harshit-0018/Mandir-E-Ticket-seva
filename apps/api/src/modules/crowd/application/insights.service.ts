import { Inject, Injectable } from "@nestjs/common";
import {
  type CrowdPattern,
  type DataClass,
  PATTERN_METHOD,
  PATTERN_MIN_SAMPLES,
  PATTERN_WEEKS,
  RECOMMENDATION_METHOD,
  type Recommendations,
} from "@mds/contracts";
import { and, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { AvailabilityService } from "../../scheduling/index.js";
import { FORECAST_STALE_MS, ForecastService, ref } from "./forecast.service.js";
import { aggregateHourly, istWeekdayHour, patternConfidence, rankSlots } from "../domain/patterns.js";
import { crowdHourlyStats, crowdSnapshots, dataSources } from "../infra/schema.js";

/** Patterns older than this are flagged stale (the worker rebuilds them hourly). */
const PATTERN_STALE_MS = 2 * 86_400_000;

/** Weekday × hour waiting-time patterns and crowd-aware slot recommendations (LLD §6.4–6.5). */
@Injectable()
export class InsightsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(AvailabilityService) private readonly availability: AvailabilityService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
  ) {}

  /** Recomputes the temple's hourly statistics over the trailing PATTERN_WEEKS. Returns the number of cells. */
  async rebuild(templeId: string): Promise<number> {
    const now = this.clock.now();
    const windowStart = new Date(now.getTime() - PATTERN_WEEKS * 7 * 86_400_000);
    return this.db.transaction(async (tx) => {
      const [samples, simulated] = await Promise.all([
        tx
          .select({
            asOf: crowdSnapshots.asOf,
            waitMin: crowdSnapshots.waitMin,
            waitMax: crowdSnapshots.waitMax,
            sourceIds: crowdSnapshots.sourceIds,
          })
          .from(crowdSnapshots)
          .where(
            and(
              eq(crowdSnapshots.templeId, templeId),
              gte(crowdSnapshots.asOf, windowStart),
              lte(crowdSnapshots.asOf, now),
              isNotNull(crowdSnapshots.waitMin),
            ),
          ),
        tx
          .select({ id: dataSources.id })
          .from(dataSources)
          .where(and(eq(dataSources.templeId, templeId), eq(dataSources.isSimulated, true))),
      ]);
      const cells = aggregateHourly(
        samples.map((r) => ({ asOf: r.asOf, wait: (r.waitMin! + r.waitMax!) / 2, sourceIds: r.sourceIds })),
        new Set(simulated.map((r) => r.id)),
      );
      // Two recomputes for the same temple (the sweep and a seed run, say) take turns, so the second
      // never inserts rows the first has just written.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`crowd-stats:${templeId}`}))`);
      await tx.delete(crowdHourlyStats).where(eq(crowdHourlyStats.templeId, templeId));
      if (cells.length) {
        await tx.insert(crowdHourlyStats).values(
          cells.map((c) => ({
            templeId,
            weekday: c.weekday,
            hour: c.hour,
            p50: c.p50,
            p90: c.p90,
            n: c.n,
            dataClass: c.simulated ? "SIMULATED" : "HISTORICAL",
            sourceIds: c.sourceIds,
            windowStart,
            windowEnd: now,
            computedAt: now,
          })),
        );
      }
      return cells.length;
    });
  }

  async pattern(templeId: string): Promise<CrowdPattern> {
    const rows = (
      await this.db.select().from(crowdHourlyStats).where(eq(crowdHourlyStats.templeId, templeId))
    ).filter((r) => r.n >= PATTERN_MIN_SAMPLES);
    if (rows.length === 0) return { pattern: null };
    const computedAt = new Date(Math.max(...rows.map((r) => r.computedAt.getTime())));
    const dataClass: DataClass = rows.some((r) => r.dataClass === "SIMULATED") ? "SIMULATED" : "HISTORICAL";
    return {
      pattern: {
        value: {
          unit: "WAIT_MINUTES",
          weeks: PATTERN_WEEKS,
          cells: rows
            .map((r) => ({ weekday: r.weekday, hour: r.hour, p50: r.p50, p90: r.p90, n: r.n }))
            .sort((a, b) => a.weekday - b.weekday || a.hour - b.hour),
        },
        dataClass,
        asOf: computedAt.toISOString(),
        sourceIds: [...new Set(rows.flatMap((r) => r.sourceIds))].sort(),
        confidence: patternConfidence(rows),
        sampleSize: rows.reduce((n, r) => n + r.n, 0),
        method: PATTERN_METHOD,
        stale: this.clock.now().getTime() - computedAt.getTime() > PATTERN_STALE_MS,
      },
    };
  }

  async recommendations(slug: string, darshanTypeId: string, date: string): Promise<Recommendations> {
    const { templeId, slots } = await this.availability.slotsWithLoad(slug, darshanTypeId, date);
    const [stats, dayForecast, lastOk, festivals] = await Promise.all([
      this.db.select().from(crowdHourlyStats).where(eq(crowdHourlyStats.templeId, templeId)),
      this.forecasts.day(templeId, date),
      this.forecasts.lastRun(templeId, "OK"),
      this.forecasts.festivalsFor(templeId, date, date),
    ]);
    // Only a fresh forecast is used; an old one falls back to the historical pattern.
    const fresh = !!lastOk && this.clock.now().getTime() - lastOk.finishedAt.getTime() <= FORECAST_STALE_MS;
    const forecast = new Map(fresh ? dayForecast.map((r) => [r.hour, r.p50]) : []);
    const cells = new Map(stats.map((r) => [`${r.weekday}:${r.hour}`, r]));
    const ranked = rankSlots(slots, cells, 3, forecast);
    let basisDataClass: DataClass | null = null;
    if (ranked.basis === "FORECAST") {
      basisDataClass = dayForecast.some((r) => r.dataClass === "SIMULATED") ? "SIMULATED" : "FORECAST";
    } else if (ranked.basis === "HISTORICAL_PATTERN") {
      // Class of the pattern cells that the ranking actually used.
      const used = slots
        .map((s) => {
          const { weekday, hour } = istWeekdayHour(s.startsAt);
          return cells.get(`${weekday}:${hour}`);
        })
        .filter((c) => c && c.n >= PATTERN_MIN_SAMPLES);
      basisDataClass = used.some((c) => c!.dataClass === "SIMULATED") ? "SIMULATED" : "HISTORICAL";
    }
    // The most significant festival that day: the temple's own first.
    const fest = [...festivals].sort((a, b) => Number(b.templeFestival) - Number(a.templeFestival))[0];
    return {
      date,
      darshanTypeId,
      method: RECOMMENDATION_METHOD,
      basis: ranked.items.length ? ranked.basis : null,
      basisDataClass: ranked.items.length ? basisDataClass : null,
      festival: fest ? ref(fest) : null,
      items: ranked.items,
    };
  }
}
