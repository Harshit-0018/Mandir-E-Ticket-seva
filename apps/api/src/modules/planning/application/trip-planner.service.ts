import { Inject, Injectable } from "@nestjs/common";
import type {
  CalmerHours,
  CrowdForecast,
  CrowdPattern,
  PublicTempleProfile,
  SupportedLocale,
  TripDay,
  TripPlan,
  TripPlanQuery,
  TripStop,
  TripWarning,
} from "@mds/contracts";
import { AppException } from "../../../common/app-exception.js";
import { Clock } from "../../../common/clock.js";
import { FestivalService } from "../../calendar/index.js";
import { CatalogQueryService } from "../../catalog/index.js";
import { ForecastService, InsightsService } from "../../crowd/index.js";
import { AvailabilityService, istToday } from "../../scheduling/index.js";
import { addDaysIso, bestOrder, calmestHours, schedule, weekdayOf } from "../domain/route.js";
import { fits, minutes, preferences, suggest, visitWindow, type Window } from "../domain/visit.js";

interface Loaded {
  slug: string;
  lat: number;
  lng: number;
  profile: PublicTempleProfile;
  pattern: CrowdPattern | null;
  forecast: CrowdForecast | null;
}

/**
 * Trip planner (ADR-044): orders up to five temples by travel distance, puts them on days, and for each visit
 * gives the opening hours, the calmer hours (forecast, else usual pattern, else none — always with the data
 * class), the festivals that day and how to book. Nothing is invented: unknown things are reported as unknown.
 */
@Injectable()
export class TripPlannerService {
  constructor(
    @Inject(Clock) private readonly clock: Clock,
    @Inject(CatalogQueryService) private readonly catalog: CatalogQueryService,
    @Inject(InsightsService) private readonly insights: InsightsService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
    @Inject(FestivalService) private readonly festivals: FestivalService,
    @Inject(AvailabilityService) private readonly availability: AvailabilityService,
  ) {}

  async plan(q: TripPlanQuery): Promise<TripPlan> {
    const now = this.clock.now();
    const today = istToday(now);
    const pref = preferences(q);
    if (q.from < today) throw new AppException("VALIDATION_FAILED", 400, "The trip cannot start in the past");
    const locale = q.locale;

    const unknown: string[] = [];
    const loaded: Loaded[] = [];
    for (const slug of q.temples) {
      const profile = await this.catalog.profile(slug, locale).catch(() => null);
      if (!profile) {
        unknown.push(slug);
        continue;
      }
      const [pattern, forecast] = await Promise.all([
        this.insights.pattern(profile.id).catch(() => null),
        this.forecasts.forecast(profile.id).catch(() => null),
      ]);
      const loc = profile.content.location;
      loaded.push({ slug, lat: loc.lat, lng: loc.lng, profile, pattern, forecast });
    }
    if (!loaded.length) throw new AppException("NOT_FOUND", 404, "None of these temples is published");

    const ordered = bestOrder(loaded);
    const sch = schedule(
      ordered,
      q.from,
      (p, date) => isOpenOn(p.profile, date),
      pref ? (pref.end - pref.start + pref.rest) / 60 : undefined,
      pref ? (pref.duration + pref.rest) / 60 : undefined,
    );
    const requestedDays = q.to ? daysBetween(q.from, q.to) + 1 : sch.daysNeeded;
    const totalDays = Math.max(requestedDays, sch.daysNeeded);
    const warnings: TripWarning[] = [];
    if (q.to && sch.daysNeeded > requestedDays)
      warnings.push({ code: "NOT_ENOUGH_DAYS", temple: null, date: null, detail: String(sch.daysNeeded) });

    const days: TripDay[] = [];
    for (let i = 0; i < Math.min(totalDays, sch.daysNeeded); i++) {
      const date = addDaysIso(q.from, i);
      const travelDay = sch.travelDays.get(i);
      if (travelDay) warnings.push({ code: "LONG_JOURNEY", temple: null, date, detail: null });
      const stops: TripStop[] = [];
      const visits = sch.placed.filter((x) => x.dayIndex === i);
      const nowIST = new Date(now.getTime() + 330 * 60_000);
      let cursor = Math.max(
        pref?.start ?? 0,
        date === today ? nowIST.getUTCHours() * 60 + nowIST.getUTCMinutes() + 1 : 0,
      );
      for (const [index, p] of visits.entries()) {
        const later = visits.slice(index + 1);
        const window = pref
          ? visitWindow(
              pref,
              cursor,
              (p.travel?.hoursApprox ?? 0) * 60,
              later.reduce((sum, x) => sum + (x.travel?.hoursApprox ?? 0) * 60, 0),
              later.length,
            )
          : null;
        const stop = await this.stop(p.point, date, locale, p.travel, ordered, window);
        if (window && stop.visit) {
          stop.visit.restMinutes = later.length && stop.visit.arrive ? window.rest : 0;
          cursor =
            (stop.visit.leaveBy ? minutes(stop.visit.leaveBy) : window.earliest + window.duration) +
            window.rest;
        }
        if (p.movedForClosure)
          warnings.push({ code: "CLOSED_MOVED", temple: p.point.slug, date, detail: null });
        for (const f of stop.festivals.filter((f) => f.busy || f.atTemple))
          warnings.push({ code: "BUSY_FESTIVAL", temple: p.point.slug, date, detail: f.name });
        if (p.point.profile.bookingMode === "DEMO")
          warnings.push({ code: "DEMO_TEMPLE", temple: p.point.slug, date: null, detail: null });
        stops.push(stop);
      }
      days.push({
        date,
        weekday: weekdayOf(date),
        travel: travelDay ? { ...travelDay, fromName: nameOf(ordered, travelDay.fromSlug, locale) } : null,
        stops,
        beyondRequested: i >= requestedDays,
      });
    }

    const totalKm = days.reduce(
      (s, d) =>
        s + (d.travel?.roadKmApprox ?? 0) + d.stops.reduce((t, x) => t + (x.travel?.roadKmApprox ?? 0), 0),
      0,
    );
    return {
      from: q.from,
      to: addDaysIso(q.from, totalDays - 1),
      requestedTo: q.to ?? null,
      days,
      daysNeeded: sch.daysNeeded,
      spareDays: Math.max(0, requestedDays - sch.daysNeeded),
      totalKmApprox: totalKm,
      warnings,
      unknown,
      locale,
    };
  }

  private async stop(
    p: Loaded,
    date: string,
    locale: SupportedLocale,
    travel: { km: number; roadKmApprox: number; hoursApprox: number; long: boolean; fromSlug: string } | null,
    all: Loaded[],
    window: Window | null,
  ): Promise<TripStop> {
    const c = p.profile.content;
    const texts = c.texts[locale] ?? c.texts.en;
    const weekday = weekdayOf(date);
    const opening = c.timings
      .filter((r) => r.days.includes(weekday))
      .map((r) => ({ opens: r.opens, closes: r.closes, label: r.label }));
    const festivals = await this.festivals.occurrencesFor(p.slug, date, date);
    const mode = p.profile.bookingMode;

    let darshanType: string | null = null;
    let slots: TripStop["booking"]["slots"] = [];
    const calmer = calmerFor(p, date, opening.length ? opening : null, window);
    let groupTooLarge = false;
    if (mode === "NATIVE" || mode === "DEMO") {
      const types = await this.availability.darshanTypes(p.slug, locale).catch(() => ({ items: [] }));
      const type = types.items.find((x) => !window || x.maxGroupSize >= window.party);
      groupTooLarge = types.items.length > 0 && !type;
      if (type) {
        darshanType = type.name;
        const day = await this.availability.day(p.slug, type.id, date, window?.party).catch(() => null);
        const open = (day?.slots ?? []).filter(
          (s) =>
            !day?.pause &&
            s.state !== "FULL" &&
            (!window ||
              (fits(window, opening, minutes(s.localStart)) &&
                minutes(s.localEnd) <= minutes(s.localStart) + window.duration)),
        );
        // Slots starting in a calmer hour first, then the rest in time order.
        const rank = (s: { localStart: string }) => {
          if (window?.early) return 0;
          const h = Number(s.localStart.slice(0, 2));
          const i = calmer.hours.findIndex((x) => x.hour === h);
          return i >= 0 ? i : 10;
        };
        slots = [...open]
          .sort((a, b) => rank(a) - rank(b) || a.localStart.localeCompare(b.localStart))
          .slice(0, 3)
          .map((s) => ({ slotId: s.slotId, localStart: s.localStart, localEnd: s.localEnd, state: s.state }));
      }
    }

    return {
      ...(window
        ? {
            visit: {
              ...suggest(window, opening, calmer, slots),
              restMinutes: 0,
              accessibility: texts.accessibility ?? c.texts.en.accessibility ?? null,
              groupTooLarge,
            },
          }
        : {}),
      temple: {
        slug: p.slug,
        name: texts.name,
        city: c.location.city,
        stateCode: c.location.stateCode,
        lat: p.lat,
        lng: p.lng,
        bookingMode: mode,
      },
      travel: travel ? { ...travel, fromName: nameOf(all, travel.fromSlug, locale) } : null,
      opening,
      timingsKnown: c.timings.length > 0,
      timingsNote: c.timingsNote ?? null,
      calmer,
      festivals: festivals.map((f) => ({
        key: f.key,
        name: f.names[locale] ?? f.names.en,
        busy: f.busy,
        atTemple: f.templeFestival,
      })),
      booking: {
        mode,
        officialUrl:
          mode === "EXTERNAL_OFFICIAL"
            ? (c.links.officialBookingUrl ?? c.links.officialWebsite ?? null)
            : (c.links.officialWebsite ?? null),
        darshanType,
        slots,
      },
    };
  }
}

function nameOf(all: Loaded[], slug: string, locale: SupportedLocale): string {
  const p = all.find((x) => x.slug === slug)?.profile;
  return p ? (p.content.texts[locale] ?? p.content.texts.en).name : slug;
}

/** Known timings without the date's weekday mean closed that day; no timings means we cannot tell (treated open). */
function isOpenOn(p: PublicTempleProfile, date: string): boolean {
  const t = p.content.timings;
  return t.length === 0 || t.some((r) => r.days.includes(weekdayOf(date)));
}

function calmerFor(
  p: Loaded,
  date: string,
  open: TripStop["opening"] | null,
  window: Window | null,
): CalmerHours {
  const inside = (hour: number) => !window || fits(window, open ?? [], hour * 60);
  const f = p.forecast?.forecast;
  if (f && !f.stale) {
    const cells = f.value.cells.filter((c) => c.date === date);
    if (cells.length >= 2 && cells.some((c) => inside(c.hour))) {
      return {
        basis: "FORECAST",
        dataClass: f.dataClass,
        asOf: f.asOf,
        confidence: f.confidence,
        sourceIds: f.sourceIds,
        hours: calmestHours(
          cells.filter((c) => inside(c.hour)),
          open,
        ).map((c) => ({
          hour: c.hour,
          lo: Math.round(c.lo),
          hi: Math.round(c.hi),
        })),
      };
    }
  }
  const pat = p.pattern?.pattern;
  if (pat && !pat.stale) {
    const wd = weekdayOf(date);
    const cells = pat.value.cells.filter((c) => c.weekday === wd && inside(c.hour));
    if (cells.length) {
      return {
        basis: "PATTERN",
        dataClass: pat.dataClass,
        asOf: pat.asOf,
        confidence: pat.confidence,
        sourceIds: pat.sourceIds,
        hours: calmestHours(cells, open).map((c) => ({
          hour: c.hour,
          lo: Math.round(c.p50),
          hi: Math.round(c.p90),
        })),
      };
    }
  }
  return { basis: "NONE", dataClass: null, asOf: null, hours: [] };
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
