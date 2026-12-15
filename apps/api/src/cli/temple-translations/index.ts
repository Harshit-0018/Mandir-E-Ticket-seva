import type { TempleTexts } from "@mds/contracts";
import { HI } from "./hi.js";
import { labelsFor } from "./labels.js";
import { TA } from "./ta.js";
import { TE } from "./te.js";

export type TranslatedLocale = "hi" | "ta" | "te";

/**
 * Body texts only (name, description, about, rules, dress code, accessibility, tips), as first published on
 * 15 Dec 2026, before place names and timing labels were added.
 */
export const BODY_TRANSLATIONS: Record<TranslatedLocale, Record<string, TempleTexts>> = {
  hi: HI,
  ta: TA,
  te: TE,
};

const withLabels = (locale: TranslatedLocale, texts: Record<string, TempleTexts>) =>
  Object.fromEntries(
    Object.entries(texts).map(([slug, t]) => [slug, { ...t, ...labelsFor(locale, slug) } as TempleTexts]),
  );

/**
 * Machine translations of the real temples' texts by language and slug (ADR-053): body plus place names,
 * timing labels and timing note. Marked MACHINE until a native speaker ticks them in the console.
 */
export const TEMPLE_TRANSLATIONS: Record<TranslatedLocale, Record<string, TempleTexts>> = {
  hi: withLabels("hi", HI),
  ta: withLabels("ta", TA),
  te: withLabels("te", TE),
};

/**
 * Languages whose machine translations (texts, place names, timing labels) native speakers have checked:
 * the founder confirmed Hindi, Tamil and Telugu on 15 Dec 2026. Exactly this text is published as REVIEWED.
 */
export const REVIEWED_LOCALES: readonly TranslatedLocale[] = ["hi", "ta", "te"];
