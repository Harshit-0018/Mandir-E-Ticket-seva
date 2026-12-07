import Link from "next/link";
import { Alert } from "@mds/ui-web";
import { SearchForm } from "@/components/search-form";
import { FestivalCard } from "@/components/festival-card";
import { NaradIcon } from "@/components/narad-icon";
import { TempleCard } from "@/components/temple-card";
import { getUpcomingFestivals, istToday } from "@/lib/festivals";
import { CrowdPill } from "@/components/crowd-pill";
import { CatalogUnavailableError, getCurrentCrowd, getFacets, searchTemples } from "@/lib/catalog";
import { formatDate } from "@/lib/format";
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
  const { t, lp, locale } = await getI18n();
  const [{ facets, featured, unavailable }, festivals] = await Promise.all([
    loadHome(),
    getUpcomingFestivals(locale, 4),
  ]);
  const today = istToday();
  const weekEnd = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const thisWeek = festivals.filter((f) => f.startsOn <= weekEnd);
  // Temples with a fresh whole-temple crowd reading (the pills themselves say where each comes from).
  const crowdNow = featured
    ? (
        await Promise.all(
          featured.items.map(async (tm) => {
            const c = await getCurrentCrowd(tm.slug);
            const z = c?.zones.find((x) => x.gateId === null);
            const v = z?.wait ?? z?.level;
            return z?.vigilance && v && !v.stale ? tm : null;
          }),
        )
      ).filter((x) => x !== null)
    : [];
  const principles = [t("web.principleSources"), t("web.principleCrowd"), t("web.principleBooking")];

  return (
    <>
      <div className="mx-auto w-full max-w-[96rem] px-4 pt-6 sm:px-6 lg:px-10">
        <section className="relative overflow-hidden rounded-[2rem] bg-brand text-on-brand shadow-lift">
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 560"
            preserveAspectRatio="xMaxYMax slice"
            className="pointer-events-none absolute inset-0 size-full text-on-brand/15"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M1060 560V330l90-190 90 190v230M960 560V420l100-80M1340 560V420l-100-80M1150 140V90M0 560h1440" />
            <circle cx="1150" cy="84" r="8" className="fill-accent" stroke="none" />
          </svg>
          <div className="relative flex min-h-[26rem] flex-col justify-center gap-6 px-6 py-12 sm:px-12 lg:min-h-[30rem] lg:px-16">
            <h1 className="max-w-4xl text-4xl font-extrabold leading-[1.05] sm:text-6xl">
              {t("web.heroTitle")}
            </h1>
            <p className="max-w-2xl text-lg text-on-brand-muted sm:text-xl">{t("web.heroSubtitle")}</p>
            <div className="max-w-3xl rounded-2xl bg-surface p-3 shadow-lift sm:p-4">
              <SearchForm />
            </div>
          </div>
        </section>
      </div>

      <div className="mx-auto flex w-full max-w-[96rem] lg:px-10 flex-col gap-14 px-4 py-12 sm:px-6">
        {unavailable && <Alert tone="error">{t("web.apiUnavailable")}</Alert>}

        <section aria-labelledby="how-heading" className="flex flex-col gap-4">
          <h2 id="how-heading" className="text-3xl font-bold">
            {t("web.howTitle")}
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {([1, 2, 3] as const).map((n) => (
              <li key={n} className="flex gap-4 rounded-2xl bg-surface p-5 shadow-card">
                <span
                  aria-hidden="true"
                  className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent font-serif text-2xl font-bold text-on-accent"
                >
                  {n}
                </span>
                <span className="flex flex-col gap-1">
                  <span className="font-serif text-xl font-bold">{t(`web.how${n}Title`)}</span>
                  <span className="text-text-muted">{t(`web.how${n}Body`)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        {crowdNow.length > 0 && (
          <section aria-labelledby="crowdnow-heading" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="crowdnow-heading" className="text-3xl font-bold">
                {t("web.crowdNowTitle")}
              </h2>
              <p className="text-text-muted">{t("web.crowdNowNote")}</p>
            </div>
            <ul className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
              {crowdNow.map((tm) => (
                <li
                  key={tm.id}
                  className="relative flex w-72 shrink-0 flex-col gap-2 rounded-2xl bg-surface p-4 shadow-card"
                >
                  <Link
                    href={lp(`/temples/${tm.slug}?tab=crowd`)}
                    lang={locale === "en" ? undefined : "en"}
                    className="font-serif text-lg font-bold leading-snug after:absolute after:inset-0"
                  >
                    {tm.name}
                  </Link>
                  <span className="text-sm text-text-muted">{tm.city}</span>
                  <CrowdPill slug={tm.slug} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {thisWeek.length > 0 && (
          <section
            aria-labelledby="week-heading"
            className="flex flex-col gap-4 rounded-3xl bg-accent p-6 text-on-accent sm:flex-row sm:items-center sm:p-8"
          >
            <div className="flex flex-1 flex-col gap-1">
              <h2 id="week-heading" className="text-3xl font-bold">
                {t("web.festivalWeekTitle")}
              </h2>
              <p>{t("web.festivalWeekBody")}</p>
            </div>
            <ul className="flex flex-wrap gap-2">
              {thisWeek.map((f) => (
                <li key={f.id} className="rounded-2xl bg-surface px-4 py-2 text-text shadow-card">
                  <span className="font-serif text-lg font-bold">{f.name}</span>
                  <span className="block text-sm text-text-muted">{formatDate(f.startsOn, locale)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {facets && facets.deities.length > 0 && (
          <section aria-labelledby="deities-heading" className="flex flex-col gap-4">
            <h2 id="deities-heading" className="text-3xl font-bold">
              {t("web.browseByDeity")}
            </h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {facets.deities.slice(0, 8).map((d) => (
                <li key={d.name}>
                  <Link
                    href={lp(`/temples?deity=${encodeURIComponent(d.name)}`)}
                    className="flex min-h-20 flex-col justify-center rounded-2xl bg-accent-soft px-5 py-4 transition-shadow hover:shadow-card"
                  >
                    <span
                      className="font-serif text-xl font-bold leading-tight"
                      lang={locale === "en" ? undefined : "en"}
                    >
                      {d.name}
                    </span>
                    <span className="text-sm text-text-muted">{d.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {facets && facets.states.length > 0 && (
          <section aria-labelledby="states-heading" className="flex flex-col gap-4">
            <h2 id="states-heading" className="text-3xl font-bold">
              {t("web.browseByState")}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {facets.states.map((s) => (
                <li key={s.code}>
                  <Link
                    href={lp(`/temples?state=${s.code}`)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-border bg-surface px-4 font-medium hover:border-accent"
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
              <h2 id="featured-heading" className="text-3xl font-bold">
                {t("web.featured")}
              </h2>
              <Link
                href={lp("/temples")}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("web.viewAll")}
              </Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {featured.items.map((temple) => (
                <li key={temple.id}>
                  <TempleCard temple={temple} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section
          aria-labelledby="trip-heading"
          className="flex flex-col gap-5 rounded-3xl bg-brand p-6 text-on-brand sm:flex-row sm:items-center sm:p-8"
        >
          <div className="flex flex-1 flex-col gap-2">
            <h2 id="trip-heading" className="text-3xl font-bold">
              {t("trip.homeTitle")}
            </h2>
            <p className="text-lg text-on-brand-muted">{t("trip.homeText")}</p>
          </div>
          <Link
            href={lp("/trip-planner")}
            className="inline-flex min-h-14 shrink-0 items-center justify-center rounded-xl bg-accent px-7 text-lg font-semibold text-on-accent hover:brightness-105 focus-visible:outline-accent"
          >
            {t("trip.submit")}
          </Link>
        </section>

        <section
          aria-labelledby="narad-heading"
          className="flex flex-col gap-5 rounded-3xl bg-accent p-6 text-on-accent sm:flex-row sm:items-center sm:p-8"
        >
          <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-brand text-accent">
            <NaradIcon className="size-14" />
          </span>
          <div className="flex flex-1 flex-col gap-2">
            <h2 id="narad-heading" className="text-3xl font-bold">
              {t("narad.promoTitle")}
            </h2>
            <p className="text-lg">{t("narad.promoBody")}</p>
          </div>
          <Link
            href={lp("/narad")}
            className="inline-flex min-h-14 shrink-0 items-center justify-center rounded-xl bg-brand px-7 text-lg font-semibold text-on-brand hover:brightness-110 focus-visible:outline-brand"
          >
            {t("narad.promoCta")}
          </Link>
        </section>

        {festivals.length > 0 && (
          <section aria-labelledby="festivals-heading" className="flex flex-col gap-4">
            <div className="flex items-end justify-between gap-4">
              <h2 id="festivals-heading" className="text-3xl font-bold">
                {t("festivals.upcomingTitle")}
              </h2>
              <Link
                href={lp("/festivals")}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("festivals.viewCalendar")}
              </Link>
            </div>
            <ul className="grid gap-4 md:grid-cols-2">
              {festivals.map((f) => (
                <li key={f.id}>
                  <FestivalCard f={f} today={today} t={t} locale={locale} compact />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="principles-heading" className="flex flex-col gap-4">
          <h2 id="principles-heading" className="text-3xl font-bold">
            {t("web.principlesTitle")}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {principles.map((p) => (
              <li key={p} className="rounded-2xl border-t-4 border-accent bg-surface p-5 shadow-card">
                {p}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
