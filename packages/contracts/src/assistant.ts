import { TripPace, TRIP_MAX_TEMPLES } from "./planning.js";
import { z } from "zod";
import { SupportedLocale } from "./domain-enums.js";

/**
 * Narad ji, the pilgrimage assistant (R3, ADR-040). Answers come only from verified temple information,
 * the crowd data (with its labels) and the festival calendar; when it does not know, it says so.
 */
export const NaradIntent = z.enum([
  "GREETING",
  "HELP",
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
  "FESTIVALS",
  "MY_BOOKINGS",
  "TRIP",
]);
export type NaradIntent = z.infer<typeof NaradIntent>;

/** Only the current plan, never a transcript or a traveller identity. */
export const NaradTrip = z
  .object({
    pendingDate: z.boolean().optional(),
    needsCount: z.boolean().optional(),
    hinglish: z.boolean().optional(),
    family: z.boolean().optional(),
    quiet: z.boolean().optional(),
    temples: z.array(z.string().regex(/^[a-z0-9-]{1,120}$/)).max(TRIP_MAX_TEMPLES),
    from: z.iso.date(),
    to: z.iso.date().optional(),
    party: z.number().int().min(1).max(20),
    pace: TripPace,
    start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  })
  .strict();
export type NaradTrip = z.infer<typeof NaradTrip>;

export const NaradCapabilities = z.object({ cloudflare: z.boolean() });
export const AskNaradBody = z
  .object({
    trip: NaradTrip.optional(),
    allowAi: z.boolean().optional(),
    question: z.string().trim().min(1).max(500),
    /** The temple the person is looking at, if any. */
    temple: z
      .string()
      .regex(/^[a-z0-9-]{1,120}$/)
      .optional(),
    locale: SupportedLocale.default("en"),
  })
  .strict();
export type AskNaradBody = z.infer<typeof AskNaradBody>;

export const NaradSource = z.object({
  title: z.string(),
  url: z.url().nullable(),
  verifiedAt: z.iso.date().nullable(),
});

export const NaradSection = z.object({
  title: z.string(),
  lines: z.array(z.string()),
  /** "notice" for warnings people must not miss (closures, demo data, stale crowd reports). */
  tone: z.enum(["normal", "notice"]),
  source: NaradSource.nullable(),
});
export type NaradSection = z.infer<typeof NaradSection>;

export const NaradAction = z.object({
  kind: z.enum([
    "temple",
    "book",
    "official",
    "directions",
    "festivals",
    "bookings",
    "website",
    "trip",
    "best-time",
  ]),
  label: z.string(),
  /** A path on our website (starting with /) or an https address. */
  href: z.string(),
});
export type NaradAction = z.infer<typeof NaradAction>;

export const NaradReply = z.object({
  trip: NaradTrip.optional(),
  /** One or two short sentences, suitable for reading aloud. */
  answer: z.string(),
  sections: z.array(NaradSection),
  actions: z.array(NaradAction),
  /** Follow-up questions to offer as buttons, in the reply's language. */
  suggestions: z.array(z.string()),
  temple: z.object({ slug: z.string(), name: z.string() }).nullable(),
  intents: z.array(NaradIntent),
  locale: SupportedLocale,
  /** Only present on AI-eligible requests. All factual answers still come from the API. */
  aiStatus: z.enum(["assisted", "fallback"]).optional(),
  understoodBy: z.enum(["rules", "none"]),
});
export type NaradReply = z.infer<typeof NaradReply>;
