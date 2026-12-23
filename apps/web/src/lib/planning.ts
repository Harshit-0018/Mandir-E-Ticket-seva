import type { BestTimeToVisit, TempleSummary, TripPlan, TripPlanQuery } from "@mds/contracts";
import type { Locale } from "@mds/i18n";
import { SERVER_API_URL } from "./api";
import { CATALOG_TAG, CatalogUnavailableError, searchTemples, templeTag } from "./catalog";

export type PlanResult = { ok: true; plan: TripPlan } | { ok: false; reason: "invalid" | "unavailable" };

/** Recalculate on each request, including manually refreshed itineraries. */
export async function getTripPlan(q: TripPlanQuery): Promise<PlanResult> {
  const qs = new URLSearchParams({ temples: q.temples.join(","), from: q.from, locale: q.locale });
  if (q.to) qs.set("to", q.to);
  for (const key of ["start", "end", "pace", "party"] as const) {
    if (q[key] !== undefined) qs.set(key, String(q[key]));
  }
  try {
    const res = await fetch(`${SERVER_API_URL}/v1/trips/plan?${qs}`, {
      cache: "no-store",
      headers: { accept: "application/json", "X-Directory-Version": "2" },
    });
    if (res.status === 400 || res.status === 404) return { ok: false, reason: "invalid" };
    if (!res.ok) return { ok: false, reason: "unavailable" };
    return { ok: true, plan: (await res.json()) as TripPlan };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** "Best time to visit" facts for a temple, or null when the temple is not published. */
export async function getBestTime(slug: string, locale: Locale): Promise<BestTimeToVisit | null> {
  let res: Response;
  try {
    res = await fetch(
      `${SERVER_API_URL}/v1/catalog/temples/${encodeURIComponent(slug)}/best-time?locale=${locale}`,
      {
        next: { revalidate: 30, tags: [CATALOG_TAG, templeTag(slug)] },
        headers: { accept: "application/json" },
      },
    );
  } catch (cause) {
    throw new CatalogUnavailableError("Best-time API unreachable", { cause });
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new CatalogUnavailableError(`Best-time API responded ${res.status}`);
  return (await res.json()) as BestTimeToVisit;
}

/** Every published temple (for the trip planner's picker), real temples first as the API lists them. */
export async function allTemples(locale: Locale = "en"): Promise<TempleSummary[]> {
  const items: TempleSummary[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await searchTemples({ page }, 50, locale);
    items.push(...r.items);
    if (items.length >= r.total || r.items.length === 0) break;
  }
  return items;
}
