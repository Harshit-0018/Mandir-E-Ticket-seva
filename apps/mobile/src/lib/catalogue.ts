import type { Locale } from "@mds/i18n";
import type { TempleSummary } from "@mds/contracts";
import { api } from "./session";

// Saved lists can include temples beyond the first search page. Never present a partial list as complete.
export async function cataloguePages(
  locale: Locale,
  current: () => boolean,
  search?: { q?: string; deity?: string },
) {
  const rows = new Map<string, TempleSummary>();
  for (let page = 1; page <= 100 && current(); page++) {
    const { data } = await api.GET("/v1/catalog/temples", {
      params: { query: { locale, pageSize: 50, page, ...search } },
    });
    if (!data) throw Error("Catalogue unavailable");
    for (const place of data.items) rows.set(place.slug, place);
    if (search || !data.total || page * 50 >= data.total) break;
  }
  return [...rows.values()];
}
