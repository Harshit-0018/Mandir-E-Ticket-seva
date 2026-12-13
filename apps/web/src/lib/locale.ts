import { stateNameIn } from "@mds/contracts";
import { DEFAULT_LOCALE, isLocale, type Locale, LOCALES } from "@mds/i18n";

/**
 * Website URLs (ADR-033): English at the plain path, Hindi under /hi, Tamil under /ta, Telugu under /te. `path` starts with "/".
 */
export function localePath(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/** Splits a browser path into its locale and the locale-free path. */
export function splitLocale(pathname: string): { locale: Locale; path: string } {
  const [, first, ...rest] = pathname.split("/");
  if (isLocale(first)) {
    // "/en/…" appears only as an internal rewrite target; treat it like the plain path.
    return { locale: first, path: `/${rest.join("/")}` };
  }
  return { locale: DEFAULT_LOCALE, path: pathname || "/" };
}

/** State or union-territory name in the page's language. */
export function stateName(code: string, locale: Locale): string {
  return stateNameIn(code, locale);
}

/** hreflang alternates for a page in every language (for metadata). */
export function languageAlternates(path: string): Record<Locale, string> {
  return Object.fromEntries(LOCALES.map((l) => [l, localePath(l, path)])) as Record<Locale, string>;
}
