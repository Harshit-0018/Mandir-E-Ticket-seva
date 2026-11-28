import { en, type MessageKey } from "./en";

export type { MessageKey } from "./en";
export type Locale = "en" | "hi";

/** Hindi catalogue arrives in M7 (reviewed translation); until then all locales fall back to English. */
const catalogues: Record<Locale, Record<MessageKey, string>> = { en, hi: en };

export function translate(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  const template = catalogues[locale][key] ?? en[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

export function createTranslator(locale: Locale = "en") {
  return (key: MessageKey, params?: Record<string, string | number>) => translate(locale, key, params);
}

export { en };
