import { locale as rootLocale } from "next/root-params";
import { createTranslator, DEFAULT_LOCALE, isLocale, type Locale, type Translator } from "@mds/i18n";
import { localePath } from "./locale";

/**
 * Server-side language of the current page, read from the [locale] root segment (next/root-params),
 * so any Server Component can translate without passing the locale down. Client Components use
 * useT()/useLocale() from ./i18n-client instead.
 */
export async function getLocale(): Promise<Locale> {
  const value = await rootLocale();
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export async function getT(): Promise<Translator> {
  return createTranslator(await getLocale());
}

/** Locale, translator and path builder for a Server Component in one call. */
export async function getI18n(): Promise<{ locale: Locale; t: Translator; lp: (path: string) => string }> {
  const locale = await getLocale();
  return { locale, t: createTranslator(locale), lp: (path) => localePath(locale, path) };
}
