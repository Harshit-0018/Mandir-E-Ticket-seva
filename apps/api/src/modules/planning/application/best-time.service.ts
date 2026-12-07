import { Inject, Injectable } from "@nestjs/common";
import type { BestTimeToVisit, SupportedLocale, TimingRow } from "@mds/contracts";
import { Clock } from "../../../common/clock.js";
import { FestivalService } from "../../calendar/index.js";
import { CatalogQueryService } from "../../catalog/index.js";
import { ForecastService, InsightsService } from "../../crowd/index.js";
import { istToday } from "../../scheduling/index.js";
import { addDaysIso, calmestHours, weekdayOf } from "../domain/route.js";

/**
 * "Best time to visit" (ADR-044): opening hours, usual waits by weekday and hour (with their data class), the
 * calmest hours of the coming days from the forecast, and the temple's festival days in the next 12 months.
 * Used by the SEO pages, the app and Narad ji. Says nothing about crowds it has no data for.
 */
@Injectable()
export class BestTimeService {
  constructor(
    @Inject(Clock) private readonly clock: Clock,
    @Inject(CatalogQueryService) private readonly catalog: CatalogQueryService,
    @Inject(InsightsService) private readonly insights: InsightsService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
    @Inject(FestivalService) private readonly festivals: FestivalService,
  ) {}

  async forTemple(slug: string, locale: SupportedLocale): Promise<BestTimeToVisit> {
    const now = this.clock.now();
    const today = istToday(now);
    const profile = await this.catalog.profile(slug, locale);
    const c = profile.content;
    const texts = c.texts[locale] ?? c.texts.en;
    const [pattern, forecast, fest] = await Promise.all([
      this.insights.pattern(profile.id).catch(() => null),
      this.forecasts.forecast(profile.id).catch(() => null),
      this.festivals.list({ from: today, to: addDaysIso(today, 365), temple: slug, locale, limit: 60 }),
    ]);

    const openAt = (weekday: number, hour: number) =>
      c.timings.length === 0 || c.timings.some((r) => r.days.includes(weekday) && covers(r, hour));

    let crowd: BestTimeToVisit["crowd"] = null;
    const pat = pattern?.pattern;
    if (pat) {
      const cells = pat.value.cells.filter((x) => openAt(x.weekday, x.hour));
      const sorted = [...cells].sort((a, b) => a.p50 - b.p50 || a.weekday - b.weekday || a.hour - b.hour);
      const pick = (x: (typeof cells)[number]) => ({
        weekday: x.weekday,
        hour: x.hour,
        p50: Math.round(x.p50),
        p90: Math.round(x.p90),
      });
      const byWeekday = [0, 1, 2, 3, 4, 5, 6]
        .map((wd) => {
          const w = cells.filter((x) => x.weekday === wd);
          return w.length
            ? { weekday: wd, p50: Math.round(w.reduce((s, x) => s + x.p50, 0) / w.length) }
            : null;
        })
        .filter((x): x is { weekday: number; p50: number } => x !== null);
      if (cells.length)
        crowd = {
          dataClass: pat.dataClass,
          weeks: pat.value.weeks,
          asOf: pat.asOf,
          quietest: sorted.slice(0, 5).map(pick),
          busiest: sorted.slice(-3).reverse().map(pick),
          byWeekday,
        };
    }

    const nextDays: BestTimeToVisit["nextDays"] = [];
    const f = forecast?.forecast;
    if (f && !f.stale) {
      const dates = [...new Set(f.value.cells.map((x) => x.date))].filter((d) => d >= today).slice(0, 7);
      for (const date of dates) {
        const wd = weekdayOf(date);
        const rows = c.timings.filter((r) => r.days.includes(wd));
        const cells = f.value.cells.filter((x) => x.date === date);
        const best = calmestHours(cells, c.timings.length ? rows : null);
        if (!best.length) continue;
        nextDays.push({
          date,
          hours: best.map((x) => ({ hour: x.hour, lo: Math.round(x.lo), hi: Math.round(x.hi) })),
          festival: cells.find((x) => x.festival)?.festival?.names[locale] ?? null,
          dataClass: f.dataClass,
        });
      }
    }

    const festivals = fest.items.map((x) => ({
      key: x.key,
      name: x.name,
      startsOn: x.startsOn,
      endsOn: x.endsOn,
      busy: x.busy,
      note: x.temples.find((t) => t.slug === slug)?.note ?? null,
    }));
    const busyMonths = [
      ...new Set(festivals.filter((x) => x.busy).map((x) => Number(x.startsOn.slice(5, 7)))),
    ].sort((a, b) => a - b);

    return {
      temple: {
        slug,
        name: texts.name,
        city: c.location.city,
        stateCode: c.location.stateCode,
        bookingMode: profile.bookingMode,
        officialWebsite: c.links.officialWebsite ?? null,
      },
      timings: c.timings.map((r) => ({ days: r.days, opens: r.opens, closes: r.closes, label: r.label })),
      timingsNote: c.timingsNote ?? null,
      visitingTips: texts.visitingTips ?? null,
      crowd,
      nextDays,
      festivals,
      busyMonths,
      locale,
      generatedAt: now.toISOString(),
    };
  }
}

function covers(r: TimingRow, hour: number): boolean {
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  return toMin(r.opens) <= hour * 60 && hour * 60 < toMin(r.closes);
}
