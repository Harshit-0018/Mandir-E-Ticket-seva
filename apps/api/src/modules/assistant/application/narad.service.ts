import { Inject, Injectable } from "@nestjs/common";
import type { AskNaradBody, NaradIntent, NaradReply } from "@mds/contracts";
import { Clock } from "../../../common/clock.js";
import { FestivalService } from "../../calendar/index.js";
import { CatalogQueryService } from "../../catalog/index.js";
import { AlertService, ForecastService, InsightsService, ObservationService } from "../../crowd/index.js";
import { compose, type FestivalFacts, TEMPLE_INTENTS, type TempleFacts } from "../domain/compose.js";
import { istDay } from "../domain/format.js";
import { findTemple, understand } from "../domain/understand.js";

const DIRECTORY_TTL_MS = 60_000;

/**
 * Narad ji (ADR-040): understands the question with rules, loads only the verified facts it needs, and lets
 * the pure composer word the reply. No language model, no invented answers.
 */
@Injectable()
export class NaradService {
  private directory: {
    at: number;
    items: { slug: string; nameEn: string; nameHi: string | null; nameTa: string | null }[];
  } | null = null;

  constructor(
    @Inject(Clock) private readonly clock: Clock,
    @Inject(CatalogQueryService) private readonly catalog: CatalogQueryService,
    @Inject(ObservationService) private readonly observations: ObservationService,
    @Inject(InsightsService) private readonly insights: InsightsService,
    @Inject(FestivalService) private readonly festivals: FestivalService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
    @Inject(AlertService) private readonly alerts: AlertService,
  ) {}

  async ask(body: AskNaradBody): Promise<NaradReply> {
    const now = this.clock.now();
    const u = understand(body.question, body.locale);
    const locale = u.locale;
    const dir = await this.templeDirectory(now.getTime());

    // A temple named in the question wins over the page the person is on.
    const names = new Map<string, string>();
    for (const t of dir) names.set(t.slug, `${t.nameEn} ${t.nameHi ?? ""} ${t.nameTa ?? ""}`);
    const slug =
      findTemple(u.normalized, names) ?? (dir.some((t) => t.slug === body.temple) ? body.temple! : null);

    const named =
      u.intents.includes("FESTIVALS") || u.intents.length === 0
        ? await this.festivals.findByName(u.normalized, locale)
        : [];
    let intents: NaradIntent[] = [...u.intents];
    if (named.length && !intents.includes("FESTIVALS")) intents.push("FESTIVALS");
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

    const [crowd, pattern, forecast, alerts, upcoming] = await Promise.all([
      templeId && intents.includes("CROWD") ? this.observations.current(templeId) : null,
      templeId && intents.includes("BEST_TIME") ? this.insights.pattern(templeId) : null,
      templeId && intents.includes("BEST_TIME") ? this.forecasts.forecast(templeId) : null,
      templeId && intents.includes("CROWD") ? this.alerts.publicActive(templeId) : [],
      intents.includes("FESTIVALS") && !named.length
        ? this.festivals
            .list({ from: today.date, temple: slug ?? undefined, locale, limit: 5 })
            .then((r) => r.items)
        : [],
    ]);
    const festivals: FestivalFacts | null = intents.includes("FESTIVALS") ? { named, upcoming } : null;

    const needsTemple = intents.some((i) => TEMPLE_INTENTS.includes(i));
    const exampleTemples =
      needsTemple && !temple
        ? dir
            .filter((t) => !t.slug.startsWith("demo-"))
            .slice(0, 4)
            .map((t) =>
              locale === "hi" ? (t.nameHi ?? t.nameEn) : locale === "ta" ? (t.nameTa ?? t.nameEn) : t.nameEn,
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
      pattern,
      forecast,
      alerts,
      festivals,
      exampleTemples,
    });
  }

  private async templeDirectory(nowMs: number) {
    if (!this.directory || nowMs - this.directory.at > DIRECTORY_TTL_MS) {
      this.directory = { at: nowMs, items: await this.catalog.directory() };
    }
    return this.directory.items;
  }
}
