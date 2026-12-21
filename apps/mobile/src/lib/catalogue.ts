import type { Locale } from "@mds/i18n";
import type { TempleSummary } from "@mds/contracts";
import { api } from "./session";

type Filter = { q?: string; deity?: string };

async function pageRows(locale: Locale, page: number, search?: Filter) {
  const { data } = await api.GET("/v1/catalog/temples", {
    params: { query: { locale, pageSize: 50, page, ...search } },
  });
  if (!data) throw Error("Catalogue unavailable");
  return data;
}
const pages = new Map<string, ReturnType<typeof pageRows>>();
// Only simultaneous requests share a response. Refreshes always get a new request.
function sharedPage(locale: Locale, page: number, search?: Filter) {
  const key = JSON.stringify([locale, page, search?.q, search?.deity]);
  const active = pages.get(key);
  if (active) return active;
  const request = pageRows(locale, page, search).finally(() => pages.delete(key));
  pages.set(key, request);
  return request;
}
// Saved lists can include temples beyond the first search page. Never present a partial list as complete.
export async function cataloguePages(
  locale: Locale,
  current: () => boolean,
  search?: { q?: string; deity?: string },
) {
  const rows = new Map<string, TempleSummary>();
  for (let page = 1; page <= 100 && current(); page++) {
    const data = await sharedPage(locale, page, search);
    for (const place of data.items) rows.set(place.slug, place);
    if (!data.total || page * (data.pageSize || 50) >= data.total) break;
    if (!data.items.length || page === 100) throw Error("Incomplete catalogue");
  }
  return [...rows.values()];
}
