import { Inject, Injectable } from "@nestjs/common";
import {
  type CrowdLevel,
  type CrowdOutlook,
  type CrowdOutlookBrief,
  type DataClass,
  DEFAULT_ALERT_WAIT_MINUTES,
  type FestivalRef,
  OUTLOOK_RANK,
  type TimingRow,
} from "@mds/contracts";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { CatalogQueryService } from "../../catalog/index.js";
import { templeGates } from "../../catalog/infra/schema.js";
import { istToday } from "../../scheduling/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { addDaysIso, buildOutlook, type ActualIn, type SnapshotIn } from "../domain/outlook.js";
import { crowdSnapshots, dataSources } from "../infra/schema.js";
import { CrowdSettingsService } from "./crowd-settings.service.js";
import { FORECAST_STALE_MS, ForecastService, istHour, ref } from "./forecast.service.js";
import { InsightsService } from "./insights.service.js";

/**
 * Crowd outlook (ADR-051): gathers the existing reports, forecast and weekday pattern for one temple and
 * hands them to the pure rules in `domain/outlook.ts`. Read-only; nothing is predicted on the request path.
 */
@Injectable()
export class OutlookService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(CrowdSettingsService) private readonly settings: CrowdSettingsService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
    @Inject(InsightsService) private readonly insights: InsightsService,
    @Inject(CatalogQueryService) private readonly catalog: CatalogQueryService,
  ) {}

  async outlook(templeId: string): Promise<CrowdOutlook> {
    const now = this.clock.now();
    const today = istToday(now);
    const last = addDaysIso(today, 6);
    const dayStart = new Date(Date.parse(`${today}T00:00:00+05:30`));
    const [temple] = await this.db
      .select({ slug: temples.slug, mode: temples.bookingMode })
      .from(temples)
      .where(eq(temples.id, templeId));
    const [s, snaps, todaySnaps, fRows, lastOk, pattern, festivals, timings] = await Promise.all([
      this.settings.get(templeId),
      // Latest snapshot per zone within the last six hours.
      this.db
        .selectDistinctOn([crowdSnapshots.gateId], { snap: crowdSnapshots, gateName: templeGates.name })
        .from(crowdSnapshots)
        .leftJoin(templeGates, eq(templeGates.id, crowdSnapshots.gateId))
        .where(
          and(
            eq(crowdSnapshots.templeId, templeId),
            gte(crowdSnapshots.asOf, new Date(now.getTime() - 6 * 3_600_000)),
            lte(crowdSnapshots.asOf, now),
          ),
        )
        .orderBy(crowdSnapshots.gateId, desc(crowdSnapshots.asOf), desc(crowdSnapshots.createdAt)),
      this.db
        .select()
        .from(crowdSnapshots)
        .where(
          and(
            eq(crowdSnapshots.templeId, templeId),
            gte(crowdSnapshots.asOf, dayStart),
            lte(crowdSnapshots.asOf, now),
          ),
        )
        .orderBy(asc(crowdSnapshots.asOf)),
      this.forecasts.range(templeId, today, last),
      this.forecasts.lastRun(templeId, "OK"),
      this.insights.pattern(templeId),
      this.forecasts.festivalsFor(templeId, today, last),
      temple ? this.timingsOf(temple.slug) : Promise.resolve([] as TimingRow[]),
    ]);

    const ids = [...new Set(snaps.flatMap((r) => r.snap.sourceIds))];
    const types = ids.length
      ? new Map(
          (
            await this.db
              .select({ id: dataSources.id, type: dataSources.type })
              .from(dataSources)
              .where(inArray(dataSources.id, ids))
          ).map((r) => [r.id, r.type]),
        )
      : new Map<string, string>();
    const snapshots: SnapshotIn[] = snaps.map(({ snap, gateName }) => ({
      gateId: snap.gateId,
      zoneName: gateName,
      asOf: snap.asOf,
      level: (snap.level as CrowdLevel | null) ?? null,
      levelClass: (snap.levelClass as DataClass | null) ?? null,
      waitMin: snap.waitMin,
      waitMax: snap.waitMax,
      waitClass: (snap.waitClass as DataClass | null) ?? null,
      sourceTypes: snap.sourceIds.map((id) => types.get(id) ?? "UNKNOWN"),
    }));

    // Past hours of today: whole-temple reports when there are any, else the busiest gate's.
    const byHour = new Map<number, typeof todaySnaps>();
    for (const r of todaySnaps) {
      const h = istHour(r.asOf);
      byHour.set(h, [...(byHour.get(h) ?? []), r]);
    }
    const actualToday: ActualIn[] = [...byHour.entries()].map(([hour, rows]) => {
      const scope = rows.some((r) => r.gateId === null) ? rows.filter((r) => r.gateId === null) : rows;
      const waits = scope
        .filter((r) => r.waitMin !== null && r.waitMax !== null)
        .map((r) => (r.waitMin! + r.waitMax!) / 2);
      const levels = scope.map((r) => r.level as CrowdLevel | null).filter((l): l is CrowdLevel => !!l);
      const level = levels.sort((a, b) => OUTLOOK_RANK[b] - OUTLOOK_RANK[a])[0] ?? null;
      const simulated = scope.some((r) => r.levelClass === "SIMULATED" || r.waitClass === "SIMULATED");
      return {
        hour,
        wait: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null,
        level,
        dataClass: simulated
          ? "SIMULATED"
          : ((scope[0]!.waitClass ?? scope[0]!.levelClass ?? "OBSERVED") as DataClass),
      };
    });

    const refs = new Map(festivals.map((f) => [f.key, ref(f)]));
    const festivalsByDate = new Map<string, FestivalRef>();
    for (const f of festivals) {
      if (!f.busy && !f.templeFestival) continue;
      for (
        let d = f.startsOn < today ? today : f.startsOn;
        d <= f.endsOn && d <= last;
        d = addDaysIso(d, 1)
      ) {
        if (!festivalsByDate.has(d) || f.templeFestival) festivalsByDate.set(d, ref(f));
      }
    }
    const alert = s.alertWaitMinutes ?? DEFAULT_ALERT_WAIT_MINUTES;
    const usableForecast = lastOk ? fRows : [];
    return buildOutlook({
      now,
      today,
      hourNow: istHour(now),
      minuteNow: new Date(now.getTime() + 330 * 60_000).getUTCMinutes(),
      timings,
      snapshots,
      freshnessMinutes: s.freshnessMinutes,
      thresholds: { moderate: alert.yellow, high: alert.orange, veryHigh: alert.red },
      forecast: usableForecast.map((r) => ({
        date: r.localDate,
        hour: r.hour,
        p50: r.p50,
        lo: r.lo,
        hi: r.hi,
        dataClass: r.dataClass as DataClass,
        festival: r.festivalKey ? (refs.get(r.festivalKey) ?? null) : null,
      })),
      forecastUpdatedAt: lastOk?.finishedAt ?? null,
      forecastStale: lastOk ? now.getTime() - lastOk.finishedAt.getTime() > FORECAST_STALE_MS : false,
      pattern: pattern.pattern?.value.cells ?? [],
      patternClass: pattern.pattern?.dataClass ?? null,
      patternUpdatedAt: pattern.pattern ? new Date(pattern.pattern.asOf) : null,
      patternWeeks: pattern.pattern?.value.weeks ?? null,
      actualToday,
      festivalsByDate,
      demo: temple?.mode === "DEMO",
    });
  }

  async brief(templeId: string): Promise<CrowdOutlookBrief> {
    const o = await this.outlook(templeId);
    return { now: o.now, advice: o.advice, bestWindow: o.bestWindow, demo: o.demo };
  }

  private async timingsOf(slug: string): Promise<TimingRow[]> {
    try {
      return (await this.catalog.profile(slug, "en")).content.timings ?? [];
    } catch {
      return [];
    }
  }
}
