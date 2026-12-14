import { Inject, Injectable } from "@nestjs/common";
import type { AskNaradBody, NaradIntent, NaradReply } from "@mds/contracts";
import { Clock } from "../../../common/clock.js";
import { FestivalService } from "../../calendar/index.js";
import { CatalogQueryService } from "../../catalog/index.js";
import {
  AlertService,
  ForecastService,
  InsightsService,
  ObservationService,
  OutlookService,
} from "../../crowd/index.js";
import { BestTimeService, TripPlannerService } from "../../planning/index.js";
import { compose, type FestivalFacts, TEMPLE_INTENTS, type TempleFacts } from "../domain/compose.js";
import { daysBetween, istDay } from "../domain/format.js";
import { tripAsk } from "../domain/trip.js";
import {
  findTemple,
  findTemples,
  mentionsFestival,
  type Understood,
  understand,
} from "../domain/understand.js";

const DIRECTORY_TTL_MS = 60_000;

/**
 * Narad ji (ADR-040): understands the question with rules, loads only the verified facts it needs, and lets
 * the pure composer word the reply. No language model, no invented answers.
 */
@Injectable()
export class NaradService {
  private directory: {
    at: number;
    items: {
      slug: string;
      nameEn: string;
      nameHi: string | null;
      nameTa: string | null;
      nameTe: string | null;
    }[];
  } | null = null;

  constructor(
    @Inject(Clock) private readonly clock: Clock,
    @Inject(CatalogQueryService) private readonly catalog: CatalogQueryService,
    @Inject(ObservationService) private readonly observations: ObservationService,
    @Inject(InsightsService) private readonly insights: InsightsService,
    @Inject(FestivalService) private readonly festivals: FestivalService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
    @Inject(AlertService) private readonly alerts: AlertService,
    @Inject(TripPlannerService) private readonly planner: TripPlannerService,
    @Inject(BestTimeService) private readonly bestTime: BestTimeService,
    @Inject(OutlookService) private readonly outlooks: OutlookService,
  ) {}

  async ask(body: AskNaradBody): Promise<NaradReply> {
    const now = this.clock.now();
    const u = understand(body.question, body.locale);
    const locale = u.locale;
    const dir = await this.templeDirectory(now.getTime());

    // A temple named in the question wins over the page the person is on.
    const names = new Map<string, string>();
    for (const t of dir)
      names.set(t.slug, `${t.nameEn} ${t.nameHi ?? ""} ${t.nameTa ?? ""} ${t.nameTe ?? ""}`);
    const namedSlug = findTemple(u.normalized, names);
    const slug = namedSlug ?? (dir.some((t) => t.slug === body.temple) ? body.temple! : null);

    // Trips: "plan a trip to Kashi and Ayodhya from 10 to 14 March", or simply two or more temples named.
    const many = findTemples(u.normalized, names);
    if (u.intents.includes("TRIP") || many.length >= 2) {
      const slugs = many.length ? many : slug ? [slug] : [];
      return this.trip(u, slugs, now);
    }

    const named =
      u.intents.includes("FESTIVALS") || u.intents.length === 0
        ? await this.festivals.findByName(u.normalized, locale)
        : [];
    let intents: NaradIntent[] = [...u.intents];
    // "Demo Ganesh Mandir timings": "Ganesh" is the temple's name here, not Ganesh Chaturthi.
    if (slug && intents.includes("FESTIVALS") && !named.length && !u.month) {
      const own = dir.find((t) => t.slug === slug);
      let rest = u.normalized;
      for (const n of [own?.nameEn, own?.nameHi, own?.nameTa, own?.nameTe])
        for (const w of (n ?? "").toLowerCase().split(/\s+/))
          if (w.length > 2) rest = rest.split(w).join(" ");
      if (!mentionsFestival(rest)) intents = intents.filter((i) => i !== "FESTIVALS");
    }
    if (named.length && !intents.includes("FESTIVALS")) intents.push("FESTIVALS");
    // "What is in January?" / "festivals next month": a month with nothing else asked means festivals.
    if (u.month && !intents.includes("FESTIVALS") && !intents.some((i) => i !== "GREETING"))
      intents.push("FESTIVALS");
    // Just a temple's name ("Somnath"): give the essentials an elderly visitor needs first.
    if (slug && intents.filter((i) => i !== "GREETING").length === 0) {
      intents = intents.concat(["TIMINGS", "CROWD", "BOOKING"]);
    }

    let temple: TempleFacts | null = null;
    let templeId: string | null = null;
    if (slug) {
      const p = await this.catalog.profile(slug, locale);
      templeId = p.id;
      const texts = p.content.texts[locale] ?? p.content.texts.en;
      temple = { slug, name: texts.name, bookingMode: p.bookingMode, content: p.content };
    }

    const today = istDay(now);
    const day = { ...istDay(now, u.dayOffset ?? 0), offset: u.dayOffset ?? 0 };

    const [crowd, pattern, forecast, alerts, upcoming, outlook] = await Promise.all([
      templeId && intents.includes("CROWD") ? this.observations.current(templeId) : null,
      templeId && intents.includes("BEST_TIME") ? this.insights.pattern(templeId) : null,
      templeId && intents.includes("BEST_TIME") ? this.forecasts.forecast(templeId) : null,
      templeId && intents.includes("CROWD") ? this.alerts.publicActive(templeId) : [],
      intents.includes("FESTIVALS") && !named.length
        ? this.festivals
            .list({ from: today.date, temple: slug ?? undefined, locale, limit: 5 })
            .then((r) => r.items)
        : [],
      // The same reading devotees see on the website and app (ADR-051), so every platform agrees.
      templeId && intents.includes("CROWD") ? this.outlooks.brief(templeId).catch(() => null) : null,
    ]);
    const bestTime =
      slug && intents.includes("BEST_TIME")
        ? await this.bestTime.forTemple(slug, locale).catch(() => null)
        : null;
    // No crowd data: the opening hours are the most useful thing to add to a "best time" answer.
    if (bestTime && !bestTime.crowd && !bestTime.nextDays.length && !intents.includes("TIMINGS"))
      intents.push("TIMINGS");
    const month =
      u.month && intents.includes("FESTIVALS") && !named.length
        ? await this.monthFestivals(u.month, u.year, today.date, locale, namedSlug)
        : undefined;
    const festivals: FestivalFacts | null = intents.includes("FESTIVALS")
      ? { named, upcoming, ...(month ? { month } : {}) }
      : null;

    const needsTemple = intents.some((i) => TEMPLE_INTENTS.includes(i));
    const exampleTemples =
      needsTemple && !temple
        ? dir
            .filter((t) => !t.slug.startsWith("demo-"))
            .slice(0, 4)
            .map((t) =>
              locale === "hi"
                ? (t.nameHi ?? t.nameEn)
                : locale === "ta"
                  ? (t.nameTa ?? t.nameEn)
                  : locale === "te"
                    ? (t.nameTe ?? t.nameEn)
                    : t.nameEn,
            )
        : [];

    return compose({
      u,
      intents,
      today,
      day,
      nowMs: now.getTime(),
      temple,
      crowd,
      outlook,
      pattern,
      forecast,
      alerts,
      festivals,
      exampleTemples,
      bestTime,
    });
  }

  /** Plans a trip for the temples named (or asks for them), using the dates in the question. */
  private async trip(u: Understood, slugs: string[], now: Date): Promise<NaradReply> {
    const locale = u.locale;
    const today = istDay(now).date;
    const base = {
      u,
      intents: ["TRIP"] as NaradIntent[],
      today: istDay(now),
      day: { ...istDay(now), offset: 0 },
      nowMs: now.getTime(),
      temple: null,
      crowd: null,
      pattern: null,
      festivals: null,
      exampleTemples: [],
    };
    if (!slugs.length) return compose({ ...base, tripAsk: tripAsk(locale) });
    const { from, to } = tripDates(u, today);
    const plan = await this.planner
      .plan({ temples: slugs.slice(0, 5), from, ...(to ? { to } : {}), locale })
      .catch(() => null);
    return compose(plan ? { ...base, trip: plan } : { ...base, tripAsk: tripAsk(locale) });
  }

  /** Every festival in the month asked about (this year, or next year once that month has passed). */
  private async monthFestivals(
    m: { index: number } | { offset: 0 | 1 },
    year: number | null,
    today: string,
    locale: AskNaradBody["locale"],
    temple: string | null,
  ) {
    const [ty, tm] = today.split("-").map(Number) as [number, number];
    let y: number;
    let mi: number;
    if ("offset" in m) {
      mi = (tm - 1 + m.offset) % 12;
      y = ty + (tm - 1 + m.offset >= 12 ? 1 : 0);
    } else {
      mi = m.index;
      y = year ?? (mi < tm - 1 ? ty + 1 : ty);
    }
    const from = `${y}-${String(mi + 1).padStart(2, "0")}-01`;
    const to = new Date(Date.UTC(y, mi + 1, 0)).toISOString().slice(0, 10);
    const tag = locale === "hi" ? "hi-IN" : locale === "ta" ? "ta-IN" : locale === "te" ? "te-IN" : "en-IN";
    const label = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${from}T00:00:00Z`),
    );
    const { items } = await this.festivals.list({ from, to, temple: temple ?? undefined, locale, limit: 50 });
    return { label, items };
  }

  private async templeDirectory(nowMs: number) {
    if (!this.directory || nowMs - this.directory.at > DIRECTORY_TTL_MS) {
      this.directory = { at: nowMs, items: await this.catalog.directory() };
    }
    return this.directory.items;
  }
}

/** Trip dates from the question: an explicit range or start, "tomorrow"/"next week", a month, or tomorrow. */
export function tripDates(u: Understood, today: string): { from: string; to: string | null } {
  const [ty] = today.split("-").map(Number) as [number];
  const iso = (y: number, m: number, d: number) =>
    `${y}-${String(m + 1).padStart(2, "0")}-${String(Math.min(d, 28 + 3)).padStart(2, "0")}`;
  const next = (m: number, d: number) => {
    let y = u.year ?? ty;
    let s = iso(y, m, d);
    if (!u.year && s < today) s = iso((y += 1), m, d);
    return s;
  };
  const r = u.range;
  let from: string;
  if (r.from) from = next(r.from.month, r.from.day);
  else if (r.startOffset !== null) from = addDays(today, r.startOffset);
  else if (u.month && "index" in u.month) {
    const first = next(u.month.index, 1);
    from = first <= today ? addDays(today, 1) : first;
  } else if (u.month && "offset" in u.month && u.month.offset === 1) {
    const [y, m] = today.split("-").map(Number) as [number, number];
    from = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  } else from = addDays(today, 1);
  if (from < today) from = today;
  // An invalid calendar date (31 February) falls back to the 1st of the next month.
  if (
    Number.isNaN(Date.parse(`${from}T00:00:00Z`)) ||
    new Date(`${from}T00:00:00Z`).toISOString().slice(0, 10) !== from
  )
    from = addDays(from.slice(0, 8) + "28", 4).slice(0, 8) + "01";
  let to: string | null = null;
  if (r.to) {
    to = iso(Number(from.slice(0, 4)), r.to.month, r.to.day);
    if (to < from) to = iso(Number(from.slice(0, 4)) + 1, r.to.month, r.to.day);
  } else if (r.days) to = addDays(from, r.days - 1);
  if (to && (Number.isNaN(Date.parse(`${to}T00:00:00Z`)) || daysBetween(from, to) > 13))
    to = addDays(from, 13);
  return { from, to };
}

function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
