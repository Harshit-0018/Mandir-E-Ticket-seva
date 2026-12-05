import { en, type MessageKey } from "./en";
import { hi } from "./hi";

export type { MessageKey } from "./en";

import type { Locale } from "./locales";

export { DEFAULT_LOCALE, INTL_LOCALE, isLocale, type Locale, LOCALES } from "./locales";
export { formatClock, formatDate, formatDateTime, formatTime, minutesSince } from "./format";

/**
 * Message-key prefixes shown on the devotee website and mobile app. Every key under them has a Hindi message
 * (checked by tests); console-only keys fall back to English until the console is translated.
 */
export const WEBSITE_PREFIXES = [
  "web.",
  "search.",
  "temple.",
  "day.",
  "weekday.",
  "facility.",
  "sourceType.",
  "avail.",
  "account.",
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
] as const;

const catalogues: Record<Locale, Partial<Record<MessageKey, string>>> = { en, hi };

export function translate(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  const template = catalogues[locale][key] ?? en[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

export type Translator = (key: MessageKey, params?: Record<string, string | number>) => string;

export function createTranslator(locale: Locale = "en"): Translator {
  return (key, params) => translate(locale, key, params);
}

export { en, hi };
