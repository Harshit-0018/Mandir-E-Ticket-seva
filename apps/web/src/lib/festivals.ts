import type { FestivalList } from "@mds/contracts";
import type { Locale } from "@mds/i18n";
import { SERVER_API_URL } from "./api";
import { CatalogUnavailableError } from "./catalog";

export const FESTIVAL_YEARS = [2026, 2027, 2028] as const;

/** Today's date in India (YYYY-MM-DD); festival dates are Indian calendar days. */
export function istToday(now = Date.now()): string {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}

export function daysUntil(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export async function getFestivals(q: {
  from?: string;
  to?: string;
  temple?: string;
  locale: Locale;
  limit?: number;
}): Promise<FestivalList> {
  const qs = new URLSearchParams({ locale: q.locale, limit: String(q.limit ?? 200) });
  if (q.from) qs.set("from", q.from);
  if (q.to) qs.set("to", q.to);
  if (q.temple) qs.set("temple", q.temple);
  let res: Response;
  try {
    // The calendar changes only when a release reloads it; ten minutes of caching keeps a fresh deploy's
    // first (possibly still empty) answer from lingering.
    res = await fetch(`${SERVER_API_URL}/v1/catalog/festivals?${qs}`, {
      next: { revalidate: 30, tags: ["festivals", "catalog"] },
      headers: { accept: "application/json", "X-Directory-Version": "2" },
    });
  } catch (cause) {
    throw new CatalogUnavailableError("Festival API unreachable", { cause });
  }
  if (!res.ok) throw new CatalogUnavailableError(`Festival API responded ${res.status}`);
  return (await res.json()) as FestivalList;
}

/** Upcoming festivals, or none when the calendar cannot be reached (they are a helpful extra, not essential). */
export async function getUpcomingFestivals(locale: Locale, limit: number, temple?: string) {
  try {
    return (await getFestivals({ from: istToday(), locale, limit, temple })).items;
  } catch {
    return [];
  }
}
