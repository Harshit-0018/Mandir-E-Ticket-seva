import type {
  CrowdOutlook,
  CatalogFacets,
  PublicTempleProfile,
  SitemapEntries,
  TempleSearchResult,
  TempleSummary,
} from "@mds/contracts";
import type { Locale } from "@mds/i18n";
import { SERVER_API_URL } from "./api";

/** Cache tags. The API's outbox handler revalidates these when content is published. */
export const CATALOG_TAG = "catalog";
export const templeTag = (slug: string) => `temple:${slug}`;

export class CatalogUnavailableError extends Error {}

async function get<T>(path: string, tags: string[], revalidate = 3600): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`${SERVER_API_URL}/v1/catalog/${path}`, {
      next: { tags, revalidate: Math.min(30, revalidate) },
      headers: { accept: "application/json", "X-Directory-Version": "2" },
    });
  } catch (cause) {
    throw new CatalogUnavailableError("Catalog API unreachable", { cause });
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new CatalogUnavailableError(`Catalog API responded ${res.status}`);
  return (await res.json()) as T;
}

export interface SearchParams {
  q?: string;
  state?: string;
  deity?: string;
  bookingMode?: TempleSummary["bookingMode"];
  page?: number;
}

export async function searchTemples(
  params: SearchParams,
  pageSize = 20,
  locale: Locale = "en",
): Promise<TempleSearchResult> {
  const qs = new URLSearchParams();
  if (locale !== "en") qs.set("locale", locale);
  if (params.q) qs.set("q", params.q);
  if (params.state) qs.set("state", params.state);
  if (params.deity) qs.set("deity", params.deity);
  if (params.bookingMode) qs.set("bookingMode", params.bookingMode);
  qs.set("page", String(params.page ?? 1));
  qs.set("pageSize", String(pageSize));
  // Search is cheap and varied; cache briefly, and drop on publish via the catalog tag.
  const result = await get<TempleSearchResult>(`temples?${qs}`, [CATALOG_TAG], 300);
  return result ?? { items: [], total: 0, page: 1, pageSize };
}

export const getFacets = async () =>
  (await get<CatalogFacets>("facets", [CATALOG_TAG])) ?? { states: [], deities: [], total: 0 };

export const getTemple = (slug: string) =>
  get<PublicTempleProfile>(`temples/${encodeURIComponent(slug)}?locale=en`, [templeTag(slug), CATALOG_TAG]);

export const getNearby = async (slug: string, locale: Locale = "en") =>
  (
    await get<{ items: TempleSummary[] }>(`temples/${encodeURIComponent(slug)}/nearby?locale=${locale}`, [
      CATALOG_TAG,
    ])
  )?.items ?? [];

/**
 * The temple's texts in the page language when they exist, else English (ADR-053). `machine` is true for a
 * machine translation nobody has checked yet, which the page must say.
 */
export function templeTexts(temple: PublicTempleProfile, locale: Locale) {
  const d = temple.content;
  const textsLocale = d.texts[locale] ? locale : "en";
  return {
    texts: d.texts[textsLocale] ?? d.texts.en,
    textsLocale,
    machine: textsLocale !== "en" && d.translationStatus[textsLocale] === "MACHINE",
  };
}

export const getSitemap = async () => (await get<SitemapEntries>("sitemap", [CATALOG_TAG]))?.items ?? [];

/** Current crowd for a temple card; cached for a minute, and null (nothing shown) if it cannot be loaded. */
/** Simple crowd outlook (ADR-051), cached for a minute. */
export async function getCrowdOutlook(slug: string, signal?: AbortSignal): Promise<CrowdOutlook | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}/v1/catalog/temples/${slug}/crowd/outlook`, {
      next: { revalidate: 60 },
      signal: signal ?? AbortSignal.timeout(5000),
      headers: { accept: "application/json" },
    });
    return res.ok ? ((await res.json()) as CrowdOutlook) : null;
  } catch {
    return null;
  }
}
