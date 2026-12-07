import type { Metadata } from "next";
import Link from "next/link";
import { INDIAN_STATES } from "@mds/contracts";
import { Alert, EmptyState } from "@mds/ui-web";
import { TempleCard } from "@/components/temple-card";
import { CatalogUnavailableError, getFacets, searchTemples } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n";
import { stateName } from "@/lib/locale";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 12;

type Query = { q?: string; state?: string; deity?: string; page?: string };

function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() ? s.trim().slice(0, 100) : undefined;
}

function parse(sp: Record<string, string | string[] | undefined>): Query {
  const state = one(sp.state);
  const page = Number(one(sp.page) ?? "1");
  return {
    q: one(sp.q),
    state: state && state in INDIAN_STATES ? state : undefined,
    deity: one(sp.deity),
    page: Number.isInteger(page) && page >= 1 && page <= 100 ? String(page) : "1",
  };
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const q = parse(await searchParams);
  const { t, locale } = await getI18n();
  const title = q.state ? t("search.statePage", { state: stateName(q.state, locale) }) : t("search.title");
  // Filtered result pages are thin duplicates; only the unfiltered list and state pages are indexed.
  const indexable = !q.q && !q.deity && q.page === "1";
  return {
    title,
    description: t("search.subtitle"),
    robots: indexable ? undefined : { index: false, follow: true },
  };
}

function href(lp: (path: string) => string, q: Query, page: number) {
  const qs = new URLSearchParams();
  if (q.q) qs.set("q", q.q);
  if (q.state) qs.set("state", q.state);
  if (q.deity) qs.set("deity", q.deity);
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return lp(s ? `/temples?${s}` : "/temples");
}

const fieldClass =
  "min-h-12 w-full rounded-xl border-2 border-border bg-surface px-3 text-base text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

export default async function TemplesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parse(await searchParams);
  const page = Number(query.page);
  const { t, lp, locale } = await getI18n();

  let data: Awaited<ReturnType<typeof searchTemples>> | null = null;
  let facets: Awaited<ReturnType<typeof getFacets>> | null = null;
  try {
    [data, facets] = await Promise.all([
      searchTemples({ q: query.q, state: query.state, deity: query.deity, page }, PAGE_SIZE),
      getFacets(),
    ]);
  } catch (e) {
    if (!(e instanceof CatalogUnavailableError)) throw e;
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const heading = query.state
    ? t("search.statePage", { state: stateName(query.state, locale) })
    : t("search.title");

  return (
    <div className="mx-auto flex w-full max-w-[96rem] lg:px-10 flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold sm:text-4xl">{heading}</h1>
        <p className="text-text-muted">{t("search.subtitle")}</p>
      </header>

      <form
        action={lp("/temples")}
        method="get"
        role="search"
        className="grid gap-3 rounded-2xl border border-border/70 bg-surface shadow-card p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="q" className="text-sm font-medium">
            {t("web.searchLabel")}
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder={t("web.searchPlaceholder")}
            maxLength={100}
            className={fieldClass}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="state" className="text-sm font-medium">
            {t("search.state")}
          </label>
          <select id="state" name="state" defaultValue={query.state ?? ""} className={fieldClass}>
            <option value="">{t("search.allStates")}</option>
            {facets?.states.map((s) => (
              <option key={s.code} value={s.code}>
                {stateName(s.code, locale)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="deity" className="text-sm font-medium">
            {t("search.deity")}
          </label>
          <select id="deity" name="deity" defaultValue={query.deity ?? ""} className={fieldClass}>
            <option value="">{t("search.allDeities")}</option>
            {facets?.deities.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="min-h-12 rounded-xl bg-primary px-6 font-medium text-on-primary hover:brightness-95"
        >
          {t("search.apply")}
        </button>
      </form>

      {!data ? (
        <Alert tone="error">{t("web.apiUnavailable")}</Alert>
      ) : (
        <section aria-labelledby="results-heading" className="flex flex-col gap-4">
          <h2 id="results-heading" className="text-lg font-semibold" aria-live="polite">
            {data.total === 1 ? t("search.resultsOne") : t("search.results", { count: data.total })}
          </h2>
          {data.items.length === 0 ? (
            <EmptyState>{t("search.noResults")}</EmptyState>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {data.items.map((temple) => (
                <li key={temple.id}>
                  <TempleCard temple={temple} />
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <nav aria-label={t("web.pagination")} className="flex items-center justify-between gap-4 pt-4">
              {page > 1 ? (
                <Link
                  rel="prev"
                  href={href(lp, query, page - 1)}
                  className="inline-flex min-h-11 items-center rounded-md border border-border px-4 hover:bg-surface-muted"
                >
                  ← {t("search.previous")}
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-text-muted">{t("search.page", { page, pages })}</span>
              {page < pages ? (
                <Link
                  rel="next"
                  href={href(lp, query, page + 1)}
                  className="inline-flex min-h-11 items-center rounded-md border border-border px-4 hover:bg-surface-muted"
                >
                  {t("search.next")} →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      )}
    </div>
  );
}
