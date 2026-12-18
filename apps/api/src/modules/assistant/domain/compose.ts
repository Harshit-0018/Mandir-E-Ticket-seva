import type {
  BestTimeToVisit,
  BookingMode,
  ContentSection,
  CrowdForecast,
  CrowdOutlookBrief,
  CrowdPattern,
  CurrentCrowd,
  Festival,
  TripPlan,
  NaradAction,
  NaradIntent,
  NaradReply,
  NaradSection,
  PublicCrowdAlert,
  SupportedLocale,
  TempleContentDocument,
} from "@mds/contracts";
import { daysBetween, friendlyHour, friendlyTime, joinList, longDate } from "./format.js";
import { PHRASES, type Phrases } from "./phrases.js";
import { preferencesForChat } from "./conversation.js";
import { bestTimeExtras, tripReply } from "./trip.js";
import type { Understood } from "./understand.js";

/** Intents that need a temple to answer. */
export const TEMPLE_INTENTS: NaradIntent[] = [
  "TIMINGS",
  "CROWD",
  "BEST_TIME",
  "BOOKING",
  "DRESS",
  "RULES",
  "ACCESSIBILITY",
  "FACILITIES",
  "DIRECTIONS",
  "ABOUT",
];

export interface TempleFacts {
  slug: string;
  name: string;
  bookingMode: BookingMode;
  content: TempleContentDocument;
}

export interface FestivalFacts {
  /** Festivals named in the question (every year we have), if any. */
  named: Festival[];
  /** The next few festivals (at the temple, when there is one). */
  upcoming: Festival[];
  /** Set when the question asked about a month: every festival in it, and the month's name. */
  month?: { label: string; items: Festival[] };
}

export interface ComposeInput {
  u: Understood;
  /** Intents to answer, after defaults were applied. */
  intents: NaradIntent[];
  today: { date: string; weekday: number };
  /** The day the question is about (today unless "tomorrow" was said). */
  day: { date: string; weekday: number; offset: number };
  /** Minutes since epoch "now", for "reported 5 minutes ago". */
  nowMs: number;
  temple: TempleFacts | null;
  crowd: CurrentCrowd | null;
  /** The devotee-facing outlook (ADR-051): its level for the whole temple wins, so Narad ji agrees with the website. */
  outlook?: CrowdOutlookBrief | null;
  pattern: CrowdPattern | null;
  /** Stored forecast (R3); preferred over the pattern for "best time" when it covers the day. */
  forecast?: CrowdForecast | null;
  /** Crowd warnings in effect (R3). */
  alerts?: PublicCrowdAlert[];
  festivals: FestivalFacts | null;
  /** Temple names to offer when Narad ji has to ask which temple. */
  exampleTemples: string[];
  /** "Best time to visit" facts (busy festival days, the temple's tip) for BEST_TIME questions. */
  bestTime?: BestTimeToVisit | null;
  /** A planned trip (TRIP), or `tripAsk` when Narad ji needs the temples first. */
  trip?: TripPlan | null;
  tripAsk?: { answer: string; action: NaradAction } | null;
}

/**
 * Builds Narad ji's reply from verified facts only. Pure: every fact comes from `input`, every sentence from
 * the phrase book, and anything unknown is said to be unknown.
 */
export function compose(input: ComposeInput): NaradReply {
  const { u, temple } = input;
  const locale = u.locale;
  const P = PHRASES[locale];
  const sections: NaradSection[] = [];
  const actions: NaradAction[] = [];
  const answers: string[] = [];
  let understood = input.intents.length > 0;

  const needsTemple = input.intents.filter((i) => TEMPLE_INTENTS.includes(i));
  for (const intent of input.intents) {
    if (TEMPLE_INTENTS.includes(intent)) continue;
    if (intent === "FESTIVALS") festivalsAnswer(input, P, locale, sections, answers, actions);
    if (intent === "TRIP" && input.trip) {
      const r = tripReply(input.trip, locale);
      answers.push(...r.answers);
      sections.push(...r.sections);
      actions.push(...r.actions);
    } else if (intent === "TRIP" && input.tripAsk) {
      answers.push(input.tripAsk.answer);
      actions.push(input.tripAsk.action);
    }
    if (intent === "MY_BOOKINGS") {
      answers.push(P.myBookings);
      actions.push({ kind: "bookings", label: P.actBookings, href: "/bookings" });
    }
  }

  if (needsTemple.length && !temple) {
    answers.push(P.whichTemple);
  } else if (temple) {
    for (const intent of needsTemple)
      templeAnswer(intent, input, temple, P, locale, sections, answers, actions);
    actions.unshift({ kind: "temple", label: P.actTemple(temple.name), href: `/temples/${temple.slug}` });
  }

  const onlySmallTalk = input.intents.every((i) => i === "GREETING" || i === "HELP");
  if (understood && onlySmallTalk) {
    answers.push(input.intents.includes("HELP") ? P.help : P.greeting);
    if (input.intents.includes("HELP")) answers.push(P.honesty);
  }
  if (!understood) answers.push(P.notUnderstood);
  if (answers.length === 0) {
    // Understood, but nothing could be said (should not happen): be honest rather than silent.
    answers.push(P.notUnderstood);
    understood = false;
  }

  return {
    answer: answers.slice(0, 2).join(" "),
    sections,
    actions: dedupe(actions),
    suggestions: suggestions(input, P, temple),
    temple: temple ? { slug: temple.slug, name: temple.name } : null,
    intents: input.intents,
    locale,
    understoodBy: understood ? "rules" : "none",
  };
}

function templeAnswer(
  intent: NaradIntent,
  input: ComposeInput,
  t: TempleFacts,
  P: Phrases,
  locale: SupportedLocale,
  sections: NaradSection[],
  answers: string[],
  actions: NaradAction[],
): void {
  const c = t.content;
  const hinglish = locale === "en" && preferencesForChat(input.u.normalized).hinglish;
  const texts = c.texts[locale] ?? c.texts.en;
  const src = (section: ContentSection) => sourceOf(c, section);
  const add = (
    title: string,
    lines: string[],
    section: ContentSection | null,
    tone: "normal" | "notice" = "normal",
  ) => sections.push({ title, lines, tone, source: section ? src(section) : null });

  switch (intent) {
    case "TIMINGS": {
      const dayName =
        input.day.offset === 1
          ? P.tomorrow
          : input.day.offset === 0
            ? P.today
            : P.weekdays[input.day.weekday]!;
      const label = `${dayName} (${P.weekdays[input.day.weekday]})`;
      if (!c.timings.length) {
        answers.push(P.timingsNone(t.name));
        add(P.timingsTitle(label), [P.timingsNone(t.name)], null, "notice");
        if (c.links.officialWebsite)
          actions.push({ kind: "website", label: P.actOfficial, href: c.links.officialWebsite });
        break;
      }
      const rows = c.timings
        .filter((r) => r.days.includes(input.day.weekday))
        .sort((a, b) => a.opens.localeCompare(b.opens))
        .map((r) => `${r.label}: ${friendlyTime(r.opens, locale)} – ${friendlyTime(r.closes, locale)}`);
      if (!rows.length) {
        answers.push(P.timingsClosed(t.name, label));
        add(P.timingsTitle(label), [P.timingsClosed(t.name, label)], "timings", "notice");
        break;
      }
      answers.push(
        hinglish
          ? t.name +
              " mein " +
              (input.day.offset === 1 ? "kal" : input.day.offset === 2 ? "parso" : "aaj") +
              " darshan ka samay hai — " +
              rows.join("; ")
          : P.timingsAnswer(t.name, dayName, rows.join("; ")),
      );
      add(P.timingsTitle(label), [...rows, ...(c.timingsNote ? [c.timingsNote] : [])], "timings");
      break;
    }
    case "CROWD": {
      const zones = input.crowd?.zones.filter((z) => z.level || z.wait) ?? [];
      if (!zones.length) {
        answers.push(
          hinglish
            ? t.name + " mein abhi kitni bheed hai, iski pakki jaankari mere paas nahi hai."
            : P.crowdNone(t.name),
        );
        add(P.crowdTitle, [P.crowdNone(t.name)], null, "notice");
        alertsSection(input, P, add);
        break;
      }
      const lines: string[] = [];
      let notice = false;
      for (const z of zones.slice(0, 4)) {
        const parts: string[] = [];
        const o = input.outlook?.now;
        const level =
          z.gateId === null && o && o.zone === null && o.freshness !== "NONE" && o.level !== "UNKNOWN"
            ? o.level
            : z.level?.value;
        if (level) parts.push(P.crowdLevel(P.levels[level] ?? level));
        if (z.wait) parts.push(P.crowdWait(z.wait.value.min, z.wait.value.max));
        const p = z.wait ?? z.level!;
        const ago = P.minutesAgo(Math.max(0, Math.round((input.nowMs - Date.parse(p.asOf)) / 60_000)));
        if (p.dataClass === "SIMULATED") {
          parts.push(P.crowdSimulated);
          notice = true;
        } else if (p.dataClass === "OBSERVED") parts.push(P.crowdReported(ago));
        else parts.push(P.crowdEstimated(ago, Math.round((p.confidence ?? 0) * 100)));
        if (p.stale) {
          parts.push(P.crowdStale);
          notice = true;
        }
        lines.push(`${z.name ?? P.overall} — ${parts.join(" ")}`);
      }
      answers.push(P.crowdAnswer(t.name, lines[0]!.split(" — ")[1]!));
      add(P.crowdTitle, lines, null, notice ? "notice" : "normal");
      alertsSection(input, P, add);
      break;
    }
    case "BEST_TIME": {
      const had =
        bestFromForecast(input, P, locale, t.name, answers, add) ||
        bestFromPattern(input, P, locale, t, answers, add);
      if (input.bestTime) {
        const x = bestTimeExtras(input.bestTime, locale, had);
        if (x.answer) answers.push(x.answer);
        sections.push(...x.sections);
        actions.push(x.action);
      } else if (!had) {
        answers.push(P.bestNone(t.name));
        add(P.bestTitle, [P.bestNone(t.name)], null);
      }
      break;
    }
    case "BOOKING": {
      const official = c.links.officialBookingUrl ?? c.links.officialWebsite;
      if (t.bookingMode === "NATIVE" || t.bookingMode === "DEMO") {
        const lines = [P.bookingHere(t.name), ...(t.bookingMode === "DEMO" ? [P.bookingDemo] : [])];
        answers.push(lines.join(" "));
        add(P.bookingTitle, lines, null, t.bookingMode === "DEMO" ? "notice" : "normal");
        actions.push({ kind: "book", label: P.actBook, href: `/temples/${t.slug}?tab=book` });
      } else if (t.bookingMode === "EXTERNAL_OFFICIAL") {
        answers.push(
          hinglish
            ? t.name + " ke darshan ki booking mandir ki official website par hi karein."
            : P.bookingOfficial(t.name),
        );
        add(P.bookingTitle, [P.bookingOfficial(t.name)], official ? "links" : null);
        if (official) actions.push({ kind: "official", label: P.actOfficial, href: official });
      } else {
        answers.push(P.bookingInfoOnly(t.name));
        add(P.bookingTitle, [P.bookingInfoOnly(t.name)], official ? "links" : null);
        if (official) actions.push({ kind: "website", label: P.actOfficial, href: official });
      }
      break;
    }
    case "DRESS": {
      const text = texts.dressCode;
      answers.push(text ? firstSentence(text) : P.dressNone(t.name));
      add(P.dressTitle, text ? paragraphs(text) : [P.dressNone(t.name)], text ? "rules" : null);
      break;
    }
    case "RULES": {
      const text = texts.rules;
      answers.push(text ? firstSentence(text) : P.rulesNone(t.name));
      add(P.rulesTitle, text ? paragraphs(text) : [P.rulesNone(t.name)], text ? "rules" : null);
      break;
    }
    case "ACCESSIBILITY": {
      const lines: string[] = [];
      if (texts.accessibility) lines.push(...paragraphs(texts.accessibility));
      const wheel = c.facilities.find((f) => f.type === "wheelchair_access");
      if (wheel) lines.push(P.wheelchair(wheel.available) + (wheel.note ? ` ${wheel.note}` : ""));
      const gates = c.gates.filter((g) => g.accessible).map((g) => g.name);
      if (gates.length) lines.push(P.accessibleGates(joinList(gates, locale)));
      if (!lines.length) {
        answers.push(P.accessNone(t.name));
        add(P.accessTitle, [P.accessNone(t.name)], null, "notice");
        break;
      }
      answers.push(lines[0]!.length > 220 ? firstSentence(lines[0]!) : lines[0]!);
      add(P.accessTitle, lines, texts.accessibility ? "accessibility" : "facilities");
      break;
    }
    case "FACILITIES": {
      if (!c.facilities.length) {
        answers.push(P.facilitiesNone(t.name));
        add(P.facilitiesTitle, [P.facilitiesNone(t.name)], null);
        break;
      }
      const lines = [...c.facilities]
        .sort((a, b) => Number(b.available) - Number(a.available))
        .map(
          (f) =>
            `${P.facilities[f.type] ?? f.type}: ${f.available ? P.available : P.notAvailable}${f.note ? ` — ${f.note}` : ""}`,
        );
      const have = c.facilities.filter((f) => f.available).map((f) => P.facilities[f.type] ?? f.type);
      answers.push(`${P.facilitiesTitle}: ${joinList(have, locale)}.`);
      add(P.facilitiesTitle, lines, "facilities");
      break;
    }
    case "DIRECTIONS": {
      const loc = c.location;
      const address = `${loc.addressLine}, ${loc.city} ${loc.pincode}`;
      answers.push(P.directionsAddress(address));
      const tips = texts.visitingTips ? paragraphs(texts.visitingTips).slice(0, 2) : [];
      add(P.directionsTitle, [P.directionsAddress(address), ...tips], "location");
      actions.push({
        kind: "directions",
        label: P.actDirections,
        href: `https://www.google.com/maps/dir/?api=1&destination=${loc.lat},${loc.lng}`,
      });
      break;
    }
    case "ABOUT": {
      answers.push(texts.shortDescription);
      add(P.aboutTitle, paragraphs(texts.about).slice(0, 2), "about");
      break;
    }
    default:
      break;
  }
}

function festivalsAnswer(
  input: ComposeInput,
  P: Phrases,
  locale: SupportedLocale,
  sections: NaradSection[],
  answers: string[],
  actions: NaradAction[],
): void {
  const f = input.festivals;
  actions.push({ kind: "festivals", label: P.actFestivals, href: "/festivals" });
  if (!f) return;
  const today = input.today.date;
  const line = (x: Festival) => {
    const days = daysBetween(today, x.startsOn);
    const date =
      x.endsOn !== x.startsOn
        ? `${longDate(x.startsOn, locale)} – ${longDate(x.endsOn, locale)}`
        : longDate(x.startsOn, locale);
    return days < 0 && daysBetween(today, x.endsOn) < 0
      ? P.festivalPast(x.name, date)
      : P.festivalNext(x.name, date, Math.max(0, days));
  };
  const source = (x: Festival) => ({ title: x.source.title, url: x.source.url, verifiedAt: x.verifiedAt });

  if (f.month && !f.named.length) {
    const { label, items } = f.month;
    if (!items.length) {
      answers.push(P.festivalMonthNone(label));
      return;
    }
    answers.push(P.festivalMonthCount(label, items.length));
    answers.push(line(items[0]!));
    sections.push({
      title: P.festivalMonth(label),
      lines: [...items.map(line), P.festivalDateNote],
      tone: "normal",
      source: source(items[0]!),
    });
    return;
  }
  if (f.named.length) {
    // "When is Diwali 2027?" → that year; "When is Diwali?" → the next one (or the latest if all are past).
    const year = input.u.year;
    let chosen = year ? f.named.filter((x) => x.startsOn.startsWith(String(year))) : [];
    if (!year) {
      const next = f.named.filter((x) => x.endsOn >= today);
      chosen = next.length
        ? [
            next[0]!,
            ...next
              .slice(1)
              .filter((x) => x.key !== next[0]!.key)
              .slice(0, 2),
          ]
        : f.named.slice(-1);
    }
    if (!chosen.length) {
      answers.push(P.festivalNone);
      return;
    }
    const first = chosen[0]!;
    answers.push(line(first));
    for (const x of chosen.slice(0, 3)) {
      const lines = [line(x), x.description];
      if (x.busy) lines.push(P.festivalBusy);
      for (const tl of x.temples) lines.push(`${tl.name}: ${tl.note}`);
      if (x.dateNote) lines.push(x.dateNote);
      sections.push({
        title: x.name,
        lines,
        tone: x.dateBasis === "EXPECTED" ? "notice" : "normal",
        source: source(x),
      });
    }
    return;
  }
  if (!f.upcoming.length) {
    answers.push(P.festivalNone);
    return;
  }
  const heading = input.temple ? P.festivalTempleUpcoming(input.temple.name) : P.festivalUpcoming;
  answers.push(line(f.upcoming[0]!));
  sections.push({
    title: heading,
    lines: [...f.upcoming.slice(0, 5).map(line), P.festivalDateNote],
    tone: "normal",
    source: source(f.upcoming[0]!),
  });
}

function suggestions(input: ComposeInput, P: Phrases, t: TempleFacts | null): string[] {
  if (t) {
    const asked = new Set(input.intents);
    const all: [NaradIntent, string][] = [
      ["TIMINGS", P.sTimings(t.name)],
      ["CROWD", P.sCrowd(t.name)],
      ["BEST_TIME", P.sBest(t.name)],
      ["ACCESSIBILITY", P.sAccess(t.name)],
      ["DRESS", P.sDress(t.name)],
      ["FESTIVALS", P.sFestivals(t.name)],
    ];
    return all
      .filter(([i]) => !asked.has(i))
      .map(([, s]) => s)
      .slice(0, 4);
  }
  const needsTemple = input.intents.some((i) => TEMPLE_INTENTS.includes(i));
  if (needsTemple && input.exampleTemples.length) {
    // Offer the same question for a few temples, so a tap answers it.
    const intent = input.intents.find((i) => TEMPLE_INTENTS.includes(i))!;
    const make: Partial<Record<NaradIntent, (n: string) => string>> = {
      TIMINGS: P.sTimings,
      CROWD: P.sCrowd,
      BEST_TIME: P.sBest,
      ACCESSIBILITY: P.sAccess,
      DRESS: P.sDress,
    };
    const f = make[intent] ?? P.sTimings;
    return input.exampleTemples.slice(0, 4).map(f);
  }
  return [P.sNextFestival, P.sExample1, P.sExample2, P.sDiwali];
}

function sourceOf(c: TempleContentDocument, section: ContentSection) {
  const p = c.provenance[section];
  const s = p ? c.sources.find((x) => x.key === p.sourceKey) : undefined;
  return s ? { title: s.title, url: s.url ?? null, verifiedAt: p!.verifiedAt } : null;
}

function paragraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

function firstSentence(text: string): string {
  const first = paragraphs(text)[0] ?? text;
  const m = /^(.{20,240}?[.।!?])(\s|$)/.exec(first);
  return m ? m[1]! : first.slice(0, 240);
}

function dedupe(actions: NaradAction[]): NaradAction[] {
  const seen = new Set<string>();
  return actions.filter((a) => (seen.has(a.href) ? false : (seen.add(a.href), true)));
}

type AddSection = (
  title: string,
  lines: string[],
  section: ContentSection | null,
  tone?: "normal" | "notice",
) => void;

/** Crowd warnings in effect (R3), each with its colour in words. */
function alertsSection(input: ComposeInput, P: Phrases, add: AddSection): void {
  const alerts = input.alerts ?? [];
  if (!alerts.length) return;
  const lines = alerts.slice(0, 4).map((a) => {
    const where = a.gate ? `${a.gate.name}: ` : "";
    const sim = a.dataClass === "SIMULATED" ? ` ${P.crowdSimulated}` : "";
    return (
      P.alertLine(P.vigilance[a.vigilance] ?? a.vigilance, `${where}${P.alertKind[a.kind] ?? a.kind}`) + sim
    );
  });
  add(P.alertsTitle, lines, null, "notice");
}

/**
 * "Best time" from the stored forecast (R3) when it covers the day asked about: the three quietest hours with
 * their expected wait, the festival of that day, and how accurate the forecast has been. False when there is
 * no usable forecast, so the caller falls back to the usual pattern.
 */
function bestFromForecast(
  input: ComposeInput,
  P: Phrases,
  locale: SupportedLocale,
  temple: string,
  answers: string[],
  add: AddSection,
): boolean {
  const f = input.forecast?.forecast;
  if (!f || f.stale) return false;
  const cells = f.value.cells.filter((c) => c.date === input.day.date);
  if (cells.length < 2) return false;
  const best = [...cells].sort((a, b) => a.p50 - b.p50 || a.hour - b.hour).slice(0, 3);
  const day =
    input.day.offset === 0 ? P.today : input.day.offset === 1 ? P.tomorrow : P.weekdays[input.day.weekday]!;
  const times = joinList(
    best.map((c) => friendlyHour(c.hour, locale)),
    locale,
  );
  const simulated = f.dataClass === "SIMULATED";
  answers.push(P.bestFromForecast(temple, day, times));
  const festival = cells.find((c) => c.festival)?.festival;
  add(
    P.bestTitle,
    [
      ...best.map(
        (c) => `${friendlyHour(c.hour, locale)}: ${P.crowdWait(Math.round(c.lo), Math.round(c.hi))}`,
      ),
      ...(festival ? [P.festivalDay(festival.names[locale] ?? festival.names.en)] : []),
      P.bestForecastBasis(
        input.forecast?.model?.trainingWeeks ?? 0,
        input.forecast?.model?.maeMinutes ?? null,
        simulated,
      ),
    ],
    null,
    simulated || festival ? "notice" : "normal",
  );
  return true;
}

/** "Best time" from the usual weekday × hour pattern. False when there is no usable pattern. */
function bestFromPattern(
  input: ComposeInput,
  P: Phrases,
  locale: SupportedLocale,
  t: TempleFacts,
  answers: string[],
  add: AddSection,
): boolean {
  const pat = input.pattern?.pattern;
  if (!pat) return false;

  const restrict = input.u.dayOffset !== null ? input.day.weekday : null;
  const cells = pat.value.cells
    .filter((cell) => restrict === null || cell.weekday === restrict)
    .sort((a, b) => a.p50 - b.p50 || a.weekday - b.weekday || a.hour - b.hour)
    .slice(0, 3);
  if (!cells.length) return false;
  const times = joinList(
    cells.map((cell) => P.weekdayHour(P.weekdays[cell.weekday]!, friendlyHour(cell.hour, locale))),
    locale,
  );
  const simulated = pat.dataClass === "SIMULATED";
  answers.push(P.bestFromPattern(t.name, times));
  add(
    P.bestTitle,
    [
      ...cells.map(
        (cell) =>
          `${P.weekdayHour(P.weekdays[cell.weekday]!, friendlyHour(cell.hour, locale))}: ${P.crowdWait(Math.round(cell.p50), Math.round(cell.p90))}`,
      ),
      P.bestPatternBasis(pat.value.weeks, simulated),
    ],
    null,
    simulated ? "notice" : "normal",
  );
  return true;
}
