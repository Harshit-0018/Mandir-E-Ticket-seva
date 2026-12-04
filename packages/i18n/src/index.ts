import { en, type MessageKey } from "./en";
import { hi } from "./hi";

export type { MessageKey } from "./en";

export const LOCALES = ["en", "hi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** BCP 47 tag for Intl formatting (Indian region, Latin digits). */
export const INTL_LOCALE: Record<Locale, string> = { en: "en-IN", hi: "hi-IN" };

/**
 * Message-key prefixes shown on the devotee website. Every key under them has a Hindi message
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
