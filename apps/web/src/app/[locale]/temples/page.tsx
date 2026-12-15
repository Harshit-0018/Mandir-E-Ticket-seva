import type { Metadata } from "next";
import Link from "next/link";
import { INDIAN_STATES } from "@mds/contracts";
import { deityName } from "@mds/i18n";
import { Alert } from "@mds/ui-web";
import { EmptyPanel } from "@/components/empty-panel";
import { PageIntro } from "@/components/page-intro";
import { TempleCard } from "@/components/temple-card";
import { CatalogUnavailableError, getFacets, searchTemples } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n";
import { stateName } from "@/lib/locale";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 12;

type Query = { q?: string; state?: string; deity?: string; page?: string; view?: string };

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
    view: one(sp.view) === "list" ? "list" : undefined,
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
  if (q.view) qs.set("view", q.view);
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return lp(s ? `/temples?${s}` : "/temples");
}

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
      searchTemples({ q: query.q, state: query.state, deity: query.deity, page }, PAGE_SIZE, locale),
      getFacets(),
    ]);
  } catch (e) {
    if (!(e instanceof CatalogUnavailableError)) throw e;
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const heading = query.state
    ? t("search.statePage", { state: stateName(query.state, locale) })
    : t("search.title");

  const filtered = Boolean(query.q || query.state || query.deity);

  return (
    <div className="container-page flex flex-col gap-10 py-10 sm:py-14">
      <PageIntro
        eyebrow={t("web.featuredEyebrow")}
        title={heading}
        intro={t("search.subtitle")}
        crumbsLabel={t("web.breadcrumb")}
        crumbs={query.state ? [{ href: lp("/temples"), label: t("search.title") }] : undefined}
      />

      <div className="flex flex-col gap-5">
        <form
          action={lp("/temples")}
          method="get"
          role="search"
          className="grid gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="q" className={ui.label}>
              {t("web.searchLabel")}
            </label>
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={query.q}
              placeholder={t("web.searchPlaceholder")}
              maxLength={100}
              className={ui.field}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="state" className={ui.label}>
              {t("search.state")}
            </label>
            <select id="state" name="state" defaultValue={query.state ?? ""} className={ui.field}>
              <option value="">{t("search.allStates")}</option>
              {facets?.states.map((s) => (
                <option key={s.code} value={s.code}>
                  {stateName(s.code, locale)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="deity" className={ui.label}>
              {t("search.deity")}
            </label>
            <select id="deity" name="deity" defaultValue={query.deity ?? ""} className={ui.field}>
              <option value="">{t("search.allDeities")}</option>
              {facets?.deities.map((d) => (
                <option key={d.name} value={d.name}>
                  {deityName(d.name, locale)}
                </option>
              ))}
            </select>
          </div>
          {query.view && <input type="hidden" name="view" value={query.view} />}
          <button type="submit" className={ui.btnPrimary}>
            {t("search.apply")}
          </button>
        </form>

        {facets && facets.deities.length > 0 && (
          <nav aria-label={t("search.byDeity")} className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
              {[
                { name: "", label: t("search.allDeities") },
                ...facets.deities
                  .slice(0, 12)
                  .map((d) => ({ name: d.name, label: deityName(d.name, locale) })),
              ].map((d) => {
                const on = (query.deity ?? "") === d.name;
                return (
                  <li key={d.name || "all"}>
                    <Link
                      href={href(lp, { ...query, deity: d.name || undefined }, 1)}
                      aria-current={on ? "page" : undefined}
                      lang={d.name && locale !== "en" ? "en" : undefined}
                      className={ui.chip}
                    >
                      {d.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>

      {!data ? (
        <Alert tone="error">{t("web.apiUnavailable")}</Alert>
      ) : (
        <section aria-labelledby="results-heading" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
            <div className="flex flex-col gap-1">
              <h2 id="results-heading" className="text-2xl" aria-live="polite">
                {data.total === 1 ? t("search.resultsOne") : t("search.results", { count: data.total })}
              </h2>
              {filtered && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
                  {[query.q && `“${query.q}”`, query.state && stateName(query.state, locale), query.deity]
                    .filter(Boolean)
                    .join(" · ")}
                  <Link href={href(lp, { view: query.view }, 1)} className={ui.link}>
                    {t("search.clearFilters")}
                  </Link>
                </p>
              )}
            </div>
            <nav
              aria-label={t("search.view")}
              className="flex gap-1 rounded-lg border border-border bg-surface p-1"
            >
              {(["grid", "list"] as const).map((v) => (
                <Link
                  key={v}
                  href={href(lp, { ...query, view: v === "list" ? "list" : undefined }, page)}
                  aria-current={(query.view ?? "grid") === v ? "page" : undefined}
                  className={ui.segment}
                >
                  {v === "grid" ? t("search.viewGrid") : t("search.viewList")}
                </Link>
              ))}
            </nav>
          </div>
          {data.items.length === 0 ? (
            <EmptyPanel
              text={t("search.noResults")}
              action={{ href: lp("/temples"), label: t("search.clearFilters") }}
            />
          ) : (
            <ul
              className={
                query.view === "list"
                  ? "grid gap-6 xl:grid-cols-2 min-[1800px]:grid-cols-3"
                  : // Fills the width: about 3 columns at 1024 px, 4 at 1366–1600 px, 5 at 1920 px.
                    "grid grid-cols-1 gap-6 sm:grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))]"
              }
            >
              {data.items.map((temple) => (
                <li key={temple.id}>
                  <TempleCard temple={temple} layout={query.view === "list" ? "list" : "grid"} />
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <nav
              aria-label={t("web.pagination")}
              className="flex items-center justify-between gap-4 border-t border-border pt-6"
            >
              {page > 1 ? (
                <Link rel="prev" href={href(lp, query, page - 1)} className={ui.btnSecondary}>
                  <span aria-hidden="true">←</span> {t("search.previous")}
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-text-muted">{t("search.page", { page, pages })}</span>
              {page < pages ? (
                <Link rel="next" href={href(lp, query, page + 1)} className={ui.btnSecondary}>
                  {t("search.next")} <span aria-hidden="true">→</span>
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
