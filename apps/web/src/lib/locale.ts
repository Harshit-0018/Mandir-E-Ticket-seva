import { INDIAN_STATES, INDIAN_STATES_HI } from "@mds/contracts";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@mds/i18n";

/**
 * Website URLs (ADR-033): English at the plain path, Hindi under /hi. `path` starts with "/".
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
  const key = code as keyof typeof INDIAN_STATES;
  return (locale === "hi" ? INDIAN_STATES_HI[key] : INDIAN_STATES[key]) ?? code;
}
