import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import type { TempleSummary } from "@mds/contracts";
import { deityName, INTL_LOCALE, type Locale } from "@mds/i18n";
import { Alert } from "@mds/ui-web";
import { whenLabel } from "@/components/festival-card";
import { HomeCrowd, type FreshCrowd } from "@/components/home-crowd";
import { NaradIcon } from "@/components/narad-icon";
import { SearchForm } from "@/components/search-form";
import { CatalogUnavailableError, getCrowdOutlook, getFacets, searchTemples } from "@/lib/catalog";
import { getUpcomingFestivals, istToday } from "@/lib/festivals";
import { HERO_PHOTO } from "@/lib/hero-photo";
import { mapLimited } from "@/lib/map-limited";
import { getI18n } from "@/lib/i18n";
import { stateName } from "@/lib/locale";

export const dynamic = "force-dynamic";

async function loadHome(locale: Locale) {
  try {
    // Demo temples are fetched separately: they are the ones with (simulated) crowd data today.
    const [facets, list, demo] = await Promise.all([
      getFacets(),
      searchTemples({}, 12, locale),
      searchTemples({ bookingMode: "DEMO" }, 6, locale),
    ]);
    return { facets, temples: list.items, demo: demo.items, unavailable: false };
  } catch (e) {
    if (e instanceof CatalogUnavailableError)
      return { facets: null, temples: [], demo: [], unavailable: true };
    throw e;
  }
}

/** Temples with a fresh whole-temple reading; observed readings first, then everything else. */
async function freshCrowds(temples: TempleSummary[]): Promise<FreshCrowd[]> {
  const budget = AbortSignal.timeout(5000);
  const found = await mapLimited(temples, 4, async (temple) => {
    if (budget.aborted) return null;
    const outlook = await getCrowdOutlook(temple.slug, budget);
    // Only a fresh report counts as "crowd now" on the home page; expectations stay on temple pages.
    return outlook && outlook.now.freshness === "FRESH" && outlook.now.level !== "UNKNOWN"
      ? { temple, outlook }
      : null;
  });
  const rank = (f: FreshCrowd) => (f.outlook.now.source === "SIMULATED" ? 1 : 0);
  return found.filter((x) => x !== null).sort((a, b) => rank(a) - rank(b));
}

/** Real temples with photos first (demo temples are fictional), then the rest. */
function pickFeatured(temples: TempleSummary[], count: number): TempleSummary[] {
  const score = (tm: TempleSummary) => (tm.bookingMode === "DEMO" ? 2 : 0) + (tm.image ? 0 : 1);
  return [...temples].sort((a, b) => score(a) - score(b)).slice(0, count);
}

function datePart(iso: string, locale: Locale, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { ...opts, timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

const lineIcon = (d: ReactNode) => (
  <svg
    aria-hidden="true"
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    className="shrink-0 text-primary"
  >
    {d}
  </svg>
);

const QUICK_ICONS = {
  temples: lineIcon(<path d="M12 2.5v2.5M8 21V11.5l4-6 4 6V21M3.5 21h17M10.5 21v-3a1.5 1.5 0 0 1 3 0v3" />),
  trip: lineIcon(
    <>
      <circle cx="6" cy="18" r="2.2" />
      <circle cx="18" cy="6" r="2.2" />
      <path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8" />
    </>,
  ),
  festivals: lineIcon(
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </>,
  ),
  bookings: lineIcon(
    <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z" />,
  ),
};

function SectionHead({
  id,
  eyebrow,
  title,
  intro,
  action,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex max-w-2xl flex-col gap-2">
        <p className="eyebrow">{eyebrow}</p>
        <h2 id={id} className="text-3xl leading-tight sm:text-4xl">
          {title}
        </h2>
        {intro && <p className="text-text-muted">{intro}</p>}
      </div>
      {action}
    </div>
  );
}

const textLink =
  "inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline";

async function DeferredCrowd({ temples, demo }: { temples: TempleSummary[]; demo: TempleSummary[] }) {
  const crowds = await freshCrowds([...temples, ...demo.filter((d) => !temples.some((x) => x.id === d.id))]);
  return <HomeCrowd fresh={crowds[0] ?? null} others={crowds.slice(1, 4).map((c) => c.temple)} />;
}

export default async function HomePage() {
  const { t, lp, locale } = await getI18n();
  const [{ facets, temples, demo, unavailable }, festivals] = await Promise.all([
    loadHome(locale),
    getUpcomingFestivals(locale, 4),
  ]);
  const today = istToday();

  const featured = pickFeatured(temples, 4);

  const quick = [
    { key: "temples", href: "/temples", title: t("web.qaTemples"), body: t("web.qaTemplesBody") },
    { key: "trip", href: "/trip-planner", title: t("web.qaTrip"), body: t("web.qaTripBody") },
    { key: "festivals", href: "/festivals", title: t("web.qaFestivals"), body: t("web.qaFestivalsBody") },
    { key: "bookings", href: "/bookings", title: t("web.qaBookings"), body: t("web.qaBookingsBody") },
  ] as const;

  const trust = [
    { title: t("web.trustSources"), body: t("web.trustSourcesBody") },
    { title: t("web.trustCrowd"), body: t("web.trustCrowdBody") },
    { title: t("web.trustBooking"), body: t("web.trustBookingBody") },
    { title: t("web.trustLanguages"), body: t("web.trustLanguagesBody") },
  ];

  return (
    <>
      {/* Hero: full-width photograph with a solid parchment panel (no gradients over the photo). */}
      <section aria-labelledby="hero-heading" className="relative border-b border-border">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-muted sm:aspect-[16/9] lg:absolute lg:inset-0 lg:aspect-auto">
          <Image
            src={HERO_PHOTO.src}
            alt={t("web.heroPhotoAlt")}
            fill
            priority
            sizes="100vw"
            className="object-cover object-[50%_45%]"
          />
          <p className="absolute top-0 right-0 max-w-full bg-brand lg:top-auto lg:bottom-0 px-3 py-1.5 text-[0.75rem] leading-snug text-on-brand-muted">
            <span className="text-on-brand">{t("web.heroPhotoCaption")}</span>
            {" · "}
            <a
              href={HERO_PHOTO.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-on-brand focus-visible:outline-on-brand"
            >
              {t("web.photoCredit", { author: HERO_PHOTO.author, licence: HERO_PHOTO.licence })}
            </a>
          </p>
        </div>
        <div className="container-page relative lg:flex lg:min-h-[40rem] lg:items-center lg:py-16">
          <div className="relative -mt-10 flex flex-col gap-5 rounded-lg border border-border bg-background p-6 sm:-mt-16 sm:p-9 lg:mt-0 lg:max-w-[38rem] lg:p-10">
            <p className="eyebrow">{t("web.heroEyebrow")}</p>
            <h1
              id="hero-heading"
              className="display-title text-[2.5rem] leading-[1.08] sm:text-5xl lg:text-[3.5rem]"
            >
              {t("web.heroTitle")}
            </h1>
            <p className="text-lg leading-relaxed text-text-muted">{t("web.heroSubtitle")}</p>
            <SearchForm variant="hero" />
          </div>
        </div>
      </section>

      <div className="container-page flex flex-col gap-20 py-12 sm:py-16 lg:gap-24">
        {unavailable && <Alert tone="error">{t("web.apiUnavailable")}</Alert>}

        {/* Quick actions */}
        <section aria-labelledby="quick-heading" className="-mt-4 sm:-mt-6">
          <h2 id="quick-heading" className="sr-only">
            {t("web.quickTitle")}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quick.map((q) => (
              <li key={q.key}>
                <Link
                  href={lp(q.href)}
                  className="group flex h-full min-h-24 items-center gap-4 rounded-lg border border-border bg-surface px-5 py-4 transition-colors hover:border-primary/50"
                >
                  {QUICK_ICONS[q.key]}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-serif text-lg leading-snug text-text">{q.title}</span>
                    <span className="text-sm text-text-muted">{q.body}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transform-none"
                  >
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Featured temples beside the crowd panel */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
          {featured.length > 0 && (
            <section aria-labelledby="featured-heading" className="flex min-w-0 flex-col gap-8 lg:col-span-8">
              <SectionHead
                id="featured-heading"
                eyebrow={t("web.featuredEyebrow")}
                title={t("web.featured")}
                intro={t("web.featuredIntro")}
                action={
                  <Link href={lp("/temples")} className={textLink}>
                    {t("web.viewAll")} <span aria-hidden="true">→</span>
                  </Link>
                }
              />
              <ul className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 [&>li:nth-child(4)]:hidden 2xl:[&>li:nth-child(4)]:block">
                {featured.map((tm) => (
                  <li key={tm.id}>
                    <article className="group relative flex h-full flex-col gap-3">
                      <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-surface-muted">
                        {tm.image ? (
                          <Image
                            src={tm.image.url}
                            alt={tm.image.alt}
                            fill
                            sizes="(min-width: 1024px) 22vw, (min-width: 640px) 33vw, 100vw"
                            className="object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
                          />
                        ) : (
                          <div aria-hidden="true" className="flex size-full items-center justify-center">
                            {QUICK_ICONS.temples}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold tracking-[0.08em] text-text-muted uppercase">
                          {tm.city}, {stateName(tm.stateCode, locale)}
                        </p>
                        <h3 className="text-xl leading-snug">
                          <Link
                            href={lp(`/temples/${tm.slug}`)}
                            lang={tm.textsLocale === locale ? undefined : "en"}
                            className="after:absolute after:inset-0 group-hover:text-primary"
                          >
                            {tm.name}
                          </Link>
                        </h3>
                        {tm.deities.length > 0 && (
                          <p className="text-sm text-text-muted">
                            {tm.deities
                              .slice(0, 2)
                              .map((x) => deityName(x, locale))
                              .join(" · ")}
                          </p>
                        )}
                        {tm.bookingMode === "DEMO" && (
                          <p className="text-sm font-medium text-warning">{t("search.demoBadge")}</p>
                        )}
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
              {facets && facets.states.length > 0 && (
                <div className="flex flex-col gap-3 border-t border-border pt-6 text-sm">
                  <p>
                    <span className="mr-2 font-semibold">{t("web.browseByState")}:</span>
                    {facets.states.map((s, i) => (
                      <span key={s.code}>
                        {i > 0 && <span aria-hidden="true"> · </span>}
                        <Link
                          href={lp(`/temples?state=${s.code}`)}
                          className="inline-block py-1.5 text-text-muted underline-offset-4 hover:text-primary hover:underline"
                        >
                          {stateName(s.code, locale)} ({s.count})
                        </Link>
                      </span>
                    ))}
                  </p>
                  {facets.deities.length > 0 && (
                    <p>
                      <span className="mr-2 font-semibold">{t("web.browseByDeity")}:</span>
                      {facets.deities.slice(0, 10).map((d, i) => (
                        <span key={d.name}>
                          {i > 0 && <span aria-hidden="true"> · </span>}
                          <Link
                            href={lp(`/temples?deity=${encodeURIComponent(d.name)}`)}
                            className="inline-block py-1.5 text-text-muted underline-offset-4 hover:text-primary hover:underline"
                          >
                            {deityName(d.name, locale)} ({d.count})
                          </Link>
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
          <div className={`self-start ${featured.length > 0 ? "lg:col-span-4" : "lg:col-span-6"}`}>
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="min-h-64 rounded-lg bg-surface-muted motion-safe:animate-pulse"
                />
              }
            >
              <DeferredCrowd temples={temples} demo={demo} />
            </Suspense>
          </div>
        </div>
      </div>

      {/* Trip planner band */}
      <section aria-labelledby="trip-heading" className="border-y border-border bg-accent-soft">
        <div className="container-page grid gap-10 py-14 lg:grid-cols-2 lg:items-center lg:gap-16 lg:py-20">
          <div className="flex flex-col gap-4">
            <p className="eyebrow">{t("web.tripEyebrow")}</p>
            <h2 id="trip-heading" className="text-3xl leading-tight sm:text-4xl">
              {t("trip.homeTitle")}
            </h2>
            <p className="max-w-xl text-lg text-text-muted">{t("trip.homeText")}</p>
            <div>
              <Link
                href={lp("/trip-planner")}
                className="mt-2 inline-flex min-h-12 items-center rounded-md bg-primary px-6 font-semibold text-on-primary transition-colors hover:bg-primary-hover"
              >
                {t("trip.submit")}
              </Link>
            </div>
          </div>
          <ol className="flex flex-col divide-y divide-border border-y border-border">
            {(["web.tripStep1", "web.tripStep2", "web.tripStep3"] as const).map((k, i) => (
              <li key={k} className="flex items-center gap-5 py-5">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-accent font-serif text-lg text-on-accent"
                >
                  {i + 1}
                </span>
                <span className="text-lg">{t(k)}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="container-page flex flex-col gap-20 pt-16 sm:pt-20 lg:gap-24">
        {/* Festivals beside Narad ji */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          {festivals.length > 0 && (
            <section
              aria-labelledby="festivals-heading"
              className="flex min-w-0 flex-col gap-6 lg:col-span-7"
            >
              <SectionHead
                id="festivals-heading"
                eyebrow={t("web.festivalsEyebrow")}
                title={t("festivals.upcomingTitle")}
                intro={t("web.festivalsIntro")}
              />
              <ul className="flex flex-col divide-y divide-border border-y border-border">
                {festivals.map((f) => {
                  const when = whenLabel(f, today, t);
                  return (
                    <li key={f.id} className="flex items-start gap-5 py-5">
                      <span
                        aria-hidden="true"
                        className="flex w-14 shrink-0 flex-col items-center border-r border-border pr-5 text-center"
                      >
                        <span className="text-xs font-semibold tracking-wide text-primary uppercase">
                          {datePart(f.startsOn, locale, { month: "short" })}
                        </span>
                        <span className="font-serif text-3xl leading-none">
                          {datePart(f.startsOn, locale, { day: "numeric" })}
                        </span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="font-serif text-xl leading-snug">
                          {f.name}
                          {f.altName && (
                            <span className="ml-2 font-sans text-sm text-text-muted">{f.altName}</span>
                          )}
                        </span>
                        <span className="text-sm text-text-muted">
                          <span className="sr-only">
                            {datePart(f.startsOn, locale, { day: "numeric", month: "long", year: "numeric" })}
                            {" · "}
                          </span>
                          {when.text}
                          {f.busy && !when.past && (
                            <>
                              {" · "}
                              <span className="font-medium text-warning">{t("festivals.busy")}</span>
                            </>
                          )}
                          {f.temples.length > 0 && (
                            <>
                              {" · "}
                              {f.temples.slice(0, 2).map((tl, i) => (
                                <span key={tl.slug}>
                                  {i > 0 && ", "}
                                  <Link
                                    href={lp(`/temples/${tl.slug}`)}
                                    className="text-primary underline underline-offset-4"
                                  >
                                    {tl.name}
                                  </Link>
                                </span>
                              ))}
                            </>
                          )}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div>
                <Link href={lp("/festivals")} className={textLink}>
                  {t("festivals.viewCalendar")} <span aria-hidden="true">→</span>
                </Link>
              </div>
            </section>
          )}

          <section
            aria-labelledby="narad-heading"
            className={`flex flex-col gap-5 self-start rounded-lg border border-border bg-surface p-7 sm:p-8 ${
              festivals.length > 0 ? "lg:col-span-5" : "lg:col-span-12"
            }`}
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-primary">
              <NaradIcon className="size-10" />
            </span>
            <p className="eyebrow">{t("web.naradEyebrow")}</p>
            <h2 id="narad-heading" className="text-3xl leading-tight">
              {t("narad.promoTitle")}
            </h2>
            <p className="text-text-muted">{t("narad.promoBody")}</p>
            <div>
              <Link
                href={lp("/narad")}
                className="inline-flex min-h-12 items-center rounded-md border border-primary px-5 font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary"
              >
                {t("narad.promoCta")}
              </Link>
            </div>
          </section>
        </div>

        {/* What you can rely on */}
        <section
          aria-labelledby="trust-heading"
          className="grid gap-8 border-t border-border pt-12 lg:grid-cols-12 lg:gap-12"
        >
          <div className="flex flex-col gap-2 lg:col-span-4">
            <p className="eyebrow">{t("web.principlesTitle")}</p>
            <h2 id="trust-heading" className="text-3xl leading-tight sm:text-4xl">
              {t("web.trustTitle")}
            </h2>
          </div>
          <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-span-8">
            {trust.map((p) => (
              <li key={p.title} className="flex flex-col gap-2 border-l border-accent pl-5">
                <h3 className="text-xl leading-snug">{p.title}</h3>
                <p className="text-text-muted">{p.body}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* For temples */}
        <section
          aria-labelledby="fortemples-heading"
          className="flex flex-col gap-6 rounded-lg border border-border bg-surface-muted p-7 sm:p-10 lg:flex-row lg:items-center lg:justify-between lg:gap-12"
        >
          <div className="flex max-w-2xl flex-col gap-2">
            <p className="eyebrow">{t("web.forTemplesEyebrow")}</p>
            <h2 id="fortemples-heading" className="text-3xl leading-tight">
              {t("web.forTemplesTitle")}
            </h2>
            <p className="text-text-muted">{t("web.forTemplesBody")}</p>
          </div>
          <Link
            href={lp("/for-temples")}
            className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-md border border-text/30 bg-surface px-6 font-semibold text-text transition-colors hover:border-text"
          >
            {t("web.forTemplesCta")}
          </Link>
        </section>
      </div>
    </>
  );
}
