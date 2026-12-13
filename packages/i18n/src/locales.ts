export const LOCALES = ["en", "hi", "ta", "te"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** BCP 47 tag for Intl formatting (Indian region, Latin digits). */
export const INTL_LOCALE: Record<Locale, string> = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", te: "te-IN" };

/** Each language's own name, for language pickers. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", hi: "हिन्दी", ta: "தமிழ்", te: "తెలుగు" };

/** Speech (voice input and read-aloud) language tag. */
export const SPEECH_LANG: Record<Locale, string> = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", te: "te-IN" };

/** Accessible name of the link to each language: in that language, with English for everyone else. */
export const LOCALE_SWITCH_LABEL: Record<Locale, string> = {
  en: "Read in English",
  hi: "हिन्दी में पढ़ें (Read in Hindi)",
  ta: "தமிழில் படிக்க (Read in Tamil)",
  te: "తెలుగులో చదవండి (Read in Telugu)",
};
