import { en, type MessageKey } from "./en";
import { hi } from "./hi";
import { ta } from "./ta";
import { te } from "./te";

export type { MessageKey } from "./en";

import type { Locale } from "./locales";
import { interpolate, type Messages, type Translator } from "./runtime";

export {
  DEFAULT_LOCALE,
  INTL_LOCALE,
  isLocale,
  type Locale,
  LOCALE_NAMES,
  LOCALE_SWITCH_LABEL,
  LOCALES,
  SPEECH_LANG,
} from "./locales";
export { deityName } from "./deities";
export { formatClock, formatDate, formatDateTime, formatRupees, formatTime, minutesSince } from "./format";

/**
 * Message-key prefixes shown on the devotee website and mobile app. Every key under them has a Hindi, a Tamil and a Telugu message
 * (checked by tests); console-only keys fall back to English until the console is translated.
 */
export const WEBSITE_PREFIXES = [
  "web.",
  "outlook.",
  "search.",
  "temple.",
  "day.",
  "weekday.",
  "facility.",
  "sourceType.",
  "avail.",
  "account.",
  "family.",
  "signin.",
  "book.",
  "bookings.",
  "pass.",
  "crowd.",
  "pattern.",
  "rec.",
  "announce.",
  "footer.",
  "legal.",
  "about.",
  "privacy.",
  "terms.",
  "waitlist.",
  "app.",
  "scanner.",
  "festivals.",
  "narad.",
  "trip.",
  "journey.",
  "passport.",
  "yatra.",
  "bestTime.",
  "forTemples.",
] as const;

const catalogues: Record<Locale, Partial<Record<MessageKey, string>>> = { en, hi, ta, te };

export function translate(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  return interpolate(catalogues[locale][key] ?? en[key], params);
}

export type { Messages, Translator } from "./runtime";

/** The website messages (and common ones) in a language, English where a translation is missing, for the browser. */
export function clientMessages(locale: Locale): Messages {
  const out: Messages = {};
  for (const key of Object.keys(en) as MessageKey[]) {
    if (key.startsWith("common.") || WEBSITE_PREFIXES.some((p) => key.startsWith(p)))
      out[key] = catalogues[locale][key] ?? en[key];
  }
  return out;
}

export function createTranslator(locale: Locale = "en"): Translator {
  return (key, params) => translate(locale, key, params);
}

export { en, hi, ta, te };
