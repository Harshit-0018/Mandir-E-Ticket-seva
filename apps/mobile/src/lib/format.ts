import { stateNameIn } from "@mds/contracts";
import type { Locale } from "@mds/i18n";

export { formatClock, formatDate, formatDateTime, formatTime } from "@mds/i18n";

/** State or union-territory name in the app's language. */
export function stateName(code: string, locale: Locale): string {
  return stateNameIn(code, locale);
}

/** Wikimedia Commons serves only standard thumbnail widths; ask for one near the size shown. */
const THUMB = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/.+\/)\d+px-([^/]+)$/;
export function commonsThumb(url: string, width: number): string {
  const step = [120, 250, 330, 500, 960, 1280].find((w) => w >= width) ?? 1280;
  const m = THUMB.exec(url);
  return m ? `${m[1]}${step}px-${m[2]}` : url;
}

/** IST calendar date `days` from now, as YYYY-MM-DD. */
export function istDate(days: number, now = Date.now()): string {
  return new Date(now + 330 * 60_000 + days * 86_400_000).toISOString().slice(0, 10);
}

/** First name from an account name (Google gives the full name); empty when there is none or it is an email. */
export function firstName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first.includes("@") ? "" : first;
}
