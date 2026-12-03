import Link from "next/link";
import { Alert } from "@mds/ui-web";
import { SearchForm } from "@/components/search-form";
import { TempleCard } from "@/components/temple-card";
import { CatalogUnavailableError, getFacets, searchTemples } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n";
import { stateName } from "@/lib/locale";

export const dynamic = "force-dynamic";

async function loadHome() {
  try {
    const [facets, featured] = await Promise.all([getFacets(), searchTemples({}, 6)]);
    return { facets, featured, unavailable: false };
  } catch (e) {
    if (e instanceof CatalogUnavailableError) return { facets: null, featured: null, unavailable: true };
    throw e;
  }
}

export default async function HomePage() {
  const [{ facets, featured, unavailable }, { t, lp, locale }] = await Promise.all([loadHome(), getI18n()]);
  const principles = [t("web.principleSources"), t("web.principleCrowd"), t("web.principleBooking")];

  return (
    <>
      <section className="border-b border-border bg-gradient-to-b from-primary/5 to-transparent">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-14 sm:px-6 sm:py-20">
          <h1 className="max-w-3xl font-serif text-3xl leading-tight sm:text-5xl">{t("web.heroTitle")}</h1>
          <p className="max-w-2xl text-lg text-text-muted">{t("web.heroSubtitle")}</p>
          <div className="max-w-2xl">
            <SearchForm />
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-12 sm:px-6">
        {unavailable && <Alert tone="error">{t("web.apiUnavailable")}</Alert>}

        {facets && facets.states.length > 0 && (
          <section aria-labelledby="states-heading" className="flex flex-col gap-4">
            <h2 id="states-heading" className="text-2xl font-semibold">
              {t("web.browseByState")}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {facets.states.map((s) => (
                <li key={s.code}>
                  <Link
                    href={lp(`/temples?state=${s.code}`)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-4 hover:border-primary"
                  >
                    {stateName(s.code, locale)}
                    <span className="text-sm text-text-muted">({s.count})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {featured && featured.items.length > 0 && (
          <section aria-labelledby="featured-heading" className="flex flex-col gap-4">
            <div className="flex items-end justify-between gap-4">
              <h2 id="featured-heading" className="text-2xl font-semibold">
                {t("web.featured")}
              </h2>
              <Link
                href={lp("/temples")}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("web.viewAll")}
              </Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.items.map((temple) => (
                <li key={temple.id}>
                  <TempleCard temple={temple} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="principles-heading" className="flex flex-col gap-4">
          <h2 id="principles-heading" className="text-2xl font-semibold">
            {t("web.principlesTitle")}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {principles.map((p) => (
              <li key={p} className="rounded-lg border border-border bg-surface p-5 text-sm">
                {p}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
