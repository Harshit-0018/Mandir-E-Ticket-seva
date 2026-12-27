import type { NaradReply } from "./assistant.js";
import { itineraryFocus, preparation, stopNotes, type YatraRoute, type PrepTask } from "./yatra.js";
export const journeyQuestions = ["next", "day", "todo", "access"] as const;
type Question = (typeof journeyQuestions)[number];
type Key =
  | `yatra.ask.${Question}`
  | `yatra.task.${PrepTask}`
  | ReturnType<typeof stopNotes>[number]
  | "yatra.dayAnswer"
  | "yatra.nextAnswer"
  | "yatra.todoAnswer"
  | "yatra.title"
  | "yatra.ended"
  | "yatra.progress"
  | "yatra.assistUnknown"
  | "yatra.extra"
  | "yatra.prepare"
  | "yatra.family"
  | "yatra.comfort"
  | "yatra.note"
  | "yatra.local"
  | "yatra.ready"
  | "yatra.empty"
  | "journey.travel"
  | "journey.route"
  | "journey.copy"
  | "trip.smart.access"
  | "trip.smart.arrival"
  | "trip.smart.until"
  | "trip.smart.depart"
  | "trip.smart.party"
  | "search.demoBadge"
  | "trip.smart.name";
type Translate = (key: Key, params?: Record<string, string | number>) => string;
type Display = {
  t: Translate;
  locale: NaradReply["locale"];
  date: (d: string) => string;
  time: (v: string) => string;
  stamp: (v: string) => string;
};
const phrases: Record<Question, RegExp> = {
  next: /^(?:what(?:'s| is) (?:my )?next(?: stop| temple)?|where (?:do i|should i) go next|my next stop|agla (?:mandir|stop) (?:kaunsa|kya|konsa) hai|अगला पड़ाव क्या है|அடுத்த கோயில் எது|తదుపరి ఆలయం ఏది)$/u,
  day: /^(?:show (?:me )?my (?:saved )?(?:route|itinerary|schedule)|my itinerary|aaj ka plan kya hai|मेरी यात्रा दिखाओ|என் பயணத்தைக் காட்டு|నా యాత్ర చూపించు)$/u,
  todo: /^(?:what(?:'s| is) left(?: to (?:do|pack|prepare))?|my checklist|what do i (?:still )?need to (?:pack|prepare)|kya (?:baaki|baki) hai|क्या बाकी है|என்ன மீதம் உள்ளது|ఇంకా ఏమి మిగిలింది)$/u,
  access:
    /^(?:access at my next stop|is my next stop accessible|my parents need help|अगले मंदिर में क्या सुविधाएँ हैं|அடுத்த கோயிலில் என்ன வசதிகள் உள்ளன|తదుపరి ఆలయంలో ఏ సౌకర్యాలు ఉన్నాయి)$/u,
};
const normalize = (q: string) =>
  q
    .trim()
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[?!.।]+$/u, "")
    .replace(/\s+/g, " ")
    .trim();
export function journeyIntent(q: string, t: Translate) {
  const text = normalize(q);
  return journeyQuestions.find((k) => normalize(t(`yatra.ask.${k}`)) === text || phrases[k].test(text));
}
/** Read-only answers about a device snapshot. No booking, account or API context. */
export function journeyAnswer(
  kind: Question,
  route: YatraRoute | null,
  now: number,
  { t, locale, date, time, stamp }: Display,
): NaradReply {
  const reply: NaradReply = {
    answer: t("yatra.empty"),
    sections: [],
    suggestions: [],
    intents: ["TRIP"],
    understoodBy: "rules",
    actions: [{ kind: "trip", label: t("yatra.title"), href: "/my-yatra" }],
    locale,
    temple: null,
  };
  if (!route) return reply;
  const section = (title: string, lines: string[], notice = false) =>
    reply.sections.push({ title, lines, tone: notice ? "notice" : "normal", source: null });
  const focus = itineraryFocus(route, now);
  const meta = [t("journey.copy", { time: stamp(new Date(route.at).toISOString()) })];
  if (route.party) meta.push(t("trip.smart.party") + " · " + route.party);
  if (route.family) meta.push(t("yatra.family"));
  if (route.comfort) meta.push(t("yatra.comfort"));
  if (kind === "todo") {
    const { list, selected } = preparation(route);
    const pending = list.filter((k) => !selected.includes(k));
    reply.answer = pending.length
      ? t("yatra.todoAnswer", { done: selected.length, total: list.length })
      : t("yatra.ready");
    if (pending.length)
      section(
        t("yatra.prepare"),
        pending.map((k) => t(`yatra.task.${k}`)),
      );
  } else if (!focus) {
    reply.answer = t("yatra.ended");
    reply.actions.push({ kind: "trip", label: t("trip.smart.name"), href: "/trip-planner" });
  } else {
    const { day, place } = focus;
    const when = date(day.date);
    const title = (p: (typeof day.places)[number]) =>
      p.name + " · " + p.city + (p.demo ? " · " + t("search.demoBadge") : "");
    reply.answer = place
      ? kind === "day"
        ? t("yatra.dayAnswer", { date: when })
        : t("yatra.nextAnswer", { place: title(place), date: when })
      : when + " · " + t("journey.travel");
    if (day.extra) section(when, [t("yatra.extra")], true);
    if (place) {
      const stops = kind === "day" ? day.places : [place];
      for (const p of stops) {
        const lines: string[] = [];
        if (kind !== "access") {
          if (p.depart) lines.push(t("trip.smart.depart", { time: time(p.depart) + " IST" }));
          if (p.arrival) lines.push(t("trip.smart.arrival") + " · " + time(p.arrival) + " IST");
          if (p.until) lines.push(t("trip.smart.until", { time: time(p.until) + " IST" }));
          lines.push(...stopNotes(p).map((k) => t(k)));
        }
        if (kind === "access" || route.comfort)
          lines.push(
            (kind === "access" ? "" : t("trip.smart.access") + " · ") +
              (p.access || t("yatra.assistUnknown")),
          );
        if (lines.length)
          section(
            kind === "day" ? title(p) : kind === "access" ? t("trip.smart.access") : t("journey.route"),
            lines,
            !!p.noFit || !!p.groupLimit,
          );
      }
      if (place.slug)
        reply.actions.push({ kind: "temple", label: place.name, href: "/temples/" + place.slug });
    }
  }
  section(t("yatra.local"), [...meta, t("yatra.note")]);
  reply.suggestions = journeyQuestions
    .filter((k) => k !== kind && (k !== "access" || focus?.place))
    .map((k) => t(`yatra.ask.${k}`));
  return reply;
}
