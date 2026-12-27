import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { INDIAN_STATES, type PublicTempleProfile, type TimingRow } from "@mds/contracts";
import { deityName, type MessageKey, type Translator } from "@mds/i18n";
import { Alert, Badge } from "@mds/ui-web";
import { AnnouncementsBanner } from "@/components/announcements-banner";
import { CrowdAlerts } from "@/components/crowd-alerts";
import { CrowdOutlookPanel } from "@/components/crowd-outlook";
import { DarshanAvailability } from "@/components/darshan-availability";
import { FestivalCard } from "@/components/festival-card";
import { TempleLiveProvider } from "@/components/temple-live";
import { ProvenanceNote } from "@/components/provenance-note";
import { TempleCard } from "@/components/temple-card";
import { TempleMark } from "@/components/temple-mark";
import { getNearby, getTemple, templeTexts } from "@/lib/catalog";
import { formatDate, formatTime } from "@/lib/format";
import { getUpcomingFestivals, istToday } from "@/lib/festivals";
import { getI18n } from "@/lib/i18n";
import { ui } from "@/lib/ui";
import { languageAlternates, stateName } from "@/lib/locale";

// Rendered per request (CSP nonce, ADR-043); the profile data itself is cached by fetch and refreshed when
// the API publishes a change (tags).
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [temple, { t, lp, locale }] = await Promise.all([getTemple(slug), getI18n()]);
  if (!temple) return { title: t("temple.notFoundTitle"), robots: { index: false } };
  const { texts } = templeTexts(temple, locale);
  const image = primaryImage(temple);
  return {
    title: texts.name,
    description: texts.shortDescription,
    alternates: {
      canonical: lp(`/temples/${temple.slug}`),
      languages: languageAlternates(`/temples/${temple.slug}`),
    },
    // Demonstration temples are fictional and must never reach search engines.
    robots: temple.bookingMode === "DEMO" ? { index: false, follow: false } : undefined,
    openGraph: {
      title: texts.name,
      description: texts.shortDescription,
      images: image
        ? [{ url: image.url, width: image.width, height: image.height, alt: image.alt }]
        : undefined,
    },
  };
}

function primaryImage(temple: PublicTempleProfile) {
  return temple.content.media.find((m) => m.primary) ?? temple.content.media[0];
}

function dayLabel(t: Translator, days: number[]): string {
  if (days.length === 7) return t("day.everyDay");
  return [...days]
    .sort((a, b) => a - b)
    .map((d) => t(`day.${d}` as MessageKey))
    .join(", ");
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="rounded-lg border border-border bg-surface p-5 sm:p-7"
    >
      <h2 id={`${id}-heading`} className="mb-4 text-2xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A side-column card that folds open on demand, so the page stays short (native, works without JS). */
function SideSection({
  id,
  title,
  open,
  children,
}: {
  id: string;
  title: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      id={id}
      open={open}
      className="group rounded-lg border border-border bg-surface [&_summary::-webkit-details-marker]:hidden"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-5 hover:bg-surface-muted">
        <h2 className="text-xl">{title}</h2>
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="shrink-0 transition-transform group-open:rotate-180"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  );
}

/** Temple content is English-only for now (ADR-033); `lang` lets screen readers pronounce it correctly. */
function Paragraphs({ text, lang }: { text: string; lang?: string }) {
  return (
    <div className="flex flex-col gap-3 leading-relaxed" lang={lang}>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className="whitespace-pre-line">
          {p}
        </p>
      ))}
    </div>
  );
}

function jsonLd(temple: PublicTempleProfile) {
  const d = temple.content;
  const image = primaryImage(temple);
  const data = {
    "@context": "https://schema.org",
    "@type": "HinduTemple",
    name: d.texts.en.name,
    description: d.texts.en.shortDescription,
    address: {
      "@type": "PostalAddress",
      streetAddress: d.location.addressLine,
      addressLocality: d.location.city,
      addressRegion: INDIAN_STATES[d.location.stateCode],
      postalCode: d.location.pincode,
      addressCountry: "IN",
    },
    geo: { "@type": "GeoCoordinates", latitude: d.location.lat, longitude: d.location.lng },
    ...(image ? { image: image.url } : {}),
    ...(d.links.officialWebsite ? { sameAs: [d.links.officialWebsite] } : {}),
  };
  // Escape "<" so content can never close the script element.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default async function TemplePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const [temple, { t, lp, locale }] = await Promise.all([getTemple(slug), getI18n()]);
  if (!temple) notFound();
  const { texts, textsLocale, machine } = templeTexts(temple, locale);
  // Place names in the page language when translated (ADR-053); English otherwise.
  const place = {
    city: texts.place?.city ?? temple.content.location.city,
    district: texts.place?.district ?? temple.content.location.district,
    addressLine: texts.place?.addressLine,
  };
  // Mark English text inside a Hindi/Tamil/Telugu page so screen readers switch voice.
  const contentLang = textsLocale === locale ? undefined : "en";
  const [nearby, festivals] = await Promise.all([
    getNearby(slug, locale).catch(() => []),
    getUpcomingFestivals(locale, 3, slug),
  ]);
  const today = istToday();

  const d = temple.content;
  const image = primaryImage(temple);
  const { lat, lng } = d.location;
  const isDemo = temple.bookingMode === "DEMO";
  const bookable = temple.bookingMode === "DEMO" || temple.bookingMode === "NATIVE";
  const tabs = [
    { key: "about", label: t("temple.about") },
    { key: "book", label: bookable ? t("temple.tabBook") : t("temple.tabBooking") },
    { key: "crowd", label: t("temple.tabCrowd") },
    ...(d.timings.length > 0 ? [{ key: "timings", label: t("temple.timings") }] : []),
    ...(texts.rules || texts.dressCode ? [{ key: "rules", label: t("temple.tabRules") }] : []),
  ] as const;
  const requested = one((await searchParams).tab);
  const tab = tabs.some((x) => x.key === requested) ? (requested as (typeof tabs)[number]["key"]) : "about";

  return (
    <TempleLiveProvider slug={temple.slug}>
      <article className="container-page flex flex-col gap-8 py-8 sm:py-12">
        {!isDemo && (
          <script
            type="application/ld+json"
            nonce={(await headers()).get("x-nonce") ?? undefined}
            dangerouslySetInnerHTML={{ __html: jsonLd(temple) }}
          />
        )}

        {isDemo && <Alert tone="info">{t("temple.demoBanner")}</Alert>}
        {contentLang && <p className="text-sm text-text-muted">{t("web.contentLanguageNote")}</p>}
        {machine && (
          <p className="text-sm text-text-muted" data-testid="machine-translation-note">
            {t("web.machineTranslationNote")}{" "}
            <Link href={`/temples/${temple.slug}`} hrefLang="en" className="underline underline-offset-2">
              {t("web.readInEnglish")}
            </Link>
          </p>
        )}
        <AnnouncementsBanner />
        <CrowdAlerts />

        <header className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-14">
          <div className="flex flex-col gap-4">
            <nav aria-label={t("web.breadcrumb")} className="text-sm text-text-muted">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li>
                  <Link href={lp("/temples")} className="underline-offset-4 hover:text-text hover:underline">
                    {t("web.navTemples")}
                  </Link>
                  <span aria-hidden="true"> /</span>
                </li>
                <li>
                  <Link
                    href={lp(`/temples?state=${d.location.stateCode}`)}
                    className="underline-offset-4 hover:text-text hover:underline"
                  >
                    {stateName(d.location.stateCode, locale)}
                  </Link>
                </li>
              </ol>
            </nav>
            {d.deities.length > 0 && (
              <p className="eyebrow" lang={contentLang}>
                <span className="sr-only">{t("temple.deities")}: </span>
                {d.deities.map((x) => deityName(x, locale)).join(" · ")}
              </p>
            )}
            <h1 className="display-title text-4xl leading-[1.1] sm:text-5xl" lang={contentLang}>
              {texts.name}
            </h1>
            <p className="text-lg leading-relaxed text-text-muted" lang={contentLang}>
              {texts.shortDescription}
            </p>
            <p className="flex items-center gap-2 text-sm font-medium">
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="shrink-0 text-primary"
              >
                <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
                <circle cx="12" cy="10" r="2.3" />
              </svg>
              {[
                place.city,
                place.district === place.city ? null : place.district,
                stateName(d.location.stateCode, locale),
              ]
                .filter(Boolean)
                .join(", ")}
            </p>

            {bookable && (
              <div className="mt-2 flex flex-wrap gap-3">
                <Link href={lp(`/temples/${temple.slug}?tab=book`)} scroll={false} className={ui.btnPrimary}>
                  {t("temple.tabBook")}
                </Link>
                <Link
                  href={lp(`/temples/${temple.slug}?tab=crowd`)}
                  scroll={false}
                  className={ui.btnSecondary}
                >
                  {t("crowd.title")}
                </Link>
              </div>
            )}
            {temple.bookingMode === "EXTERNAL_OFFICIAL" && d.links.officialBookingUrl && (
              <div className="mt-2 flex flex-col gap-3 rounded-lg border border-border bg-surface-muted p-4">
                <a
                  href={d.links.officialBookingUrl}
                  target="_blank"
                  rel="noopener noreferrer external"
                  className={`${ui.btnPrimary} w-fit`}
                >
                  {t("temple.bookOfficial")}
                  <span aria-hidden="true">↗</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
                <p className="text-sm">{t("temple.bookOfficialNote")}</p>
              </div>
            )}
            {temple.bookingMode === "INFO_ONLY" && (
              <p className="mt-2 rounded-lg border border-border bg-surface-muted p-4 text-sm">
                {t("temple.infoOnlyNote")}
              </p>
            )}
            <p className="flex flex-wrap gap-x-5 gap-y-1">
              <Link
                href={lp(`/temples/${temple.slug}/best-time-to-visit`)}
                className={`${ui.link} inline-flex min-h-11 items-center`}
              >
                {t("bestTime.link")} <span aria-hidden="true">&nbsp;→</span>
              </Link>
              <Link
                href={lp(`/trip-planner?temples=${temple.slug}`)}
                className={`${ui.link} inline-flex min-h-11 items-center`}
              >
                {t("trip.addToTrip")} <span aria-hidden="true">&nbsp;→</span>
              </Link>
              {!isDemo && (
                <Link
                  href={lp("/passport?temple=" + temple.slug)}
                  className={ui.link + " inline-flex min-h-12 items-center"}
                >
                  {t("passport.add")} →
                </Link>
              )}
            </p>
          </div>

          {image ? (
            <figure className="flex flex-col gap-2">
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-surface-muted xl:aspect-[16/10] min-[1800px]:aspect-[16/9]">
                <Image
                  src={image.url}
                  alt={image.alt}
                  fill
                  priority
                  sizes="(min-width: 1024px) 45vw, 100vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="text-xs text-text-muted">
                <a
                  href={image.sourcePageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline-offset-2 hover:underline"
                >
                  {t("temple.photoCredit", { credit: image.credit, licence: image.licence })}
                </a>
              </figcaption>
            </figure>
          ) : (
            <div
              aria-hidden="true"
              className="hidden aspect-[4/3] items-center justify-center rounded-lg border border-border bg-surface-muted lg:flex xl:aspect-[16/10] min-[1800px]:aspect-[16/9]"
            >
              <TempleMark size={72} className="text-text-muted/50" />
            </div>
          )}
        </header>

        <nav
          aria-label={t("temple.sections")}
          className="-mx-4 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:px-0"
        >
          <ul className="flex w-max gap-6 sm:gap-8">
            {tabs.map((tb) => (
              <li key={tb.key}>
                <Link
                  href={lp(`/temples/${temple.slug}${tb.key === "about" ? "" : `?tab=${tb.key}`}`)}
                  scroll={false}
                  aria-current={tb.key === tab ? "page" : undefined}
                  className={ui.tab}
                >
                  {tb.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem] 2xl:grid-cols-[minmax(0,1fr)_28rem] xl:gap-10">
          <div className="flex min-w-0 flex-col gap-6">
            {tab === "about" && (
              <>
                <Section id="about" title={t("temple.about")}>
                  <Paragraphs text={texts.about} lang={contentLang} />
                  <ProvenanceNote doc={d} section="about" />
                </Section>
                {texts.visitingTips && (
                  <Section id="tips" title={t("temple.visitingTips")}>
                    <Paragraphs text={texts.visitingTips} lang={contentLang} />
                  </Section>
                )}
                {festivals.length > 0 && (
                  <section aria-labelledby="festivals-heading" className="flex flex-col gap-4">
                    <div className="flex items-end justify-between gap-4">
                      <h2 id="festivals-heading" className="text-2xl font-semibold">
                        {t("festivals.templeTitle")}
                      </h2>
                      <Link
                        href={lp("/festivals")}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {t("festivals.viewCalendar")}
                      </Link>
                    </div>
                    <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {festivals.map((f) => (
                        <li key={f.id}>
                          <FestivalCard f={f} today={today} t={t} locale={locale} compact />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {nearby.length > 0 && (
                  <section aria-labelledby="nearby-heading" className="flex flex-col gap-4">
                    <h2 id="nearby-heading" className="text-2xl font-semibold">
                      {t("temple.nearby")}
                    </h2>
                    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                      {nearby.map((n) => (
                        <li key={n.id}>
                          <TempleCard temple={n} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
            {tab === "book" &&
              (bookable ? (
                <DarshanAvailability slug={temple.slug} isDemo={isDemo} />
              ) : (
                <Section id="booking" title={t("temple.tabBooking")}>
                  {temple.bookingMode === "EXTERNAL_OFFICIAL" && d.links.officialBookingUrl ? (
                    <div className="flex flex-col gap-3">
                      <p>{t("temple.bookOfficialNote")}</p>
                      <a
                        href={d.links.officialBookingUrl}
                        target="_blank"
                        rel="noopener noreferrer external"
                        className={`${ui.btnPrimary} w-fit`}
                      >
                        {t("temple.bookOfficial")}
                        <span aria-hidden="true">↗</span>
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </div>
                  ) : (
                    <p>{t("temple.infoOnlyNote")}</p>
                  )}
                </Section>
              ))}
            {tab === "crowd" && (
              <CrowdOutlookPanel
                slug={temple.slug}
                bookable={bookable}
                officialUrl={
                  temple.bookingMode === "EXTERNAL_OFFICIAL" ? (d.links.officialBookingUrl ?? null) : null
                }
              />
            )}
            {tab === "timings" && (
              <>
                {d.timings.length > 0 && (
                  <Section id="timings" title={t("temple.timings")}>
                    <table className="w-full text-left">
                      <caption className="sr-only">{t("temple.timings")}</caption>
                      <tbody>
                        {d.timings.map((row: TimingRow, i) => (
                          <tr key={i} className="border-b border-border last:border-0">
                            <th scope="row" className="py-2 pr-4 font-medium">
                              {texts.timingLabels?.[i] ?? row.label}
                              <span className="block text-sm font-normal text-text-muted">
                                {dayLabel(t, row.days)}
                              </span>
                            </th>
                            <td className="py-2 text-right tabular-nums">
                              {formatTime(row.opens)} – {formatTime(row.closes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-3 text-sm text-text-muted">
                      {texts.timingsNote ?? d.timingsNote ?? t("temple.timingsHint")}
                    </p>
                    <ProvenanceNote doc={d} section="timings" />
                  </Section>
                )}
              </>
            )}
            {tab === "rules" && (
              <>
                {(texts.rules || texts.dressCode) && (
                  <Section id="rules" title={t("temple.rules")}>
                    <div className="flex flex-col gap-4">
                      {texts.rules && (
                        <div>
                          <h3 className="mb-1 font-semibold">{t("temple.rulesLabel")}</h3>
                          <Paragraphs text={texts.rules} lang={contentLang} />
                        </div>
                      )}
                      {texts.dressCode && (
                        <div>
                          <h3 className="mb-1 font-semibold">{t("temple.dressCode")}</h3>
                          <Paragraphs text={texts.dressCode} lang={contentLang} />
                        </div>
                      )}
                    </div>
                    <ProvenanceNote doc={d} section="rules" />
                  </Section>
                )}
              </>
            )}
          </div>

          <aside aria-label={t("temple.atAGlance")} className="flex flex-col gap-3">
            <SideSection open id="getting-there" title={t("temple.gettingThere")}>
              <address className="not-italic">
                {place.addressLine ?? d.location.addressLine}
                <br />
                {place.city} {d.location.pincode}
              </address>
              {d.visitorGuide && (
                <>
                  <p className="mt-3 font-medium">
                    {t("temple.guide.travel", { rail: d.visitorGuide.rail, airport: d.visitorGuide.airport })}
                  </p>
                  <p className="text-sm mt-1">{t("temple.guide.onward")}</p>
                  {d.visitorGuide.festival && (
                    <p className="mt-3 font-medium">
                      {t("temple.guide.festival", { name: d.visitorGuide.festival.name })}
                    </p>
                  )}
                  {d.visitorGuide.aarti && (
                    <p className="mt-3 font-medium">
                      {t("temple.guide.aarti", { times: d.visitorGuide.aarti.times.join(" · ") })}
                    </p>
                  )}
                  {d.visitorGuide.advice && (
                    <p className="mt-3 font-medium">{t(`temple.guide.${d.visitorGuide.advice.code}`)}</p>
                  )}
                </>
              )}
              <ul className="mt-4 flex flex-col gap-2">
                <li>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("temple.openGoogleMaps")} <span aria-hidden="true">&nbsp;↗</span>
                  </a>
                </li>
                <li>
                  <a
                    href={`https://maps.apple.com/?daddr=${lat},${lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("temple.openAppleMaps")} <span aria-hidden="true">&nbsp;↗</span>
                  </a>
                </li>
              </ul>
              <ProvenanceNote doc={d} section="location" />
            </SideSection>

            {d.facilities.length > 0 && (
              <SideSection id="facilities" title={t("temple.facilities")}>
                <ul className="flex flex-col gap-2">
                  {d.facilities.map((f) => (
                    <li key={f.type} className="flex items-start gap-2">
                      <span aria-hidden="true" className={f.available ? "text-success" : "text-text-muted"}>
                        {f.available ? "✓" : "✕"}
                      </span>
                      <span>
                        {t(`facility.${f.type}` as MessageKey)}
                        <span className="sr-only">
                          : {f.available ? t("temple.available") : t("temple.notAvailable")}
                        </span>
                        {!f.available && (
                          <span className="text-sm text-text-muted"> ({t("temple.notAvailable")})</span>
                        )}
                        {f.note && <span className="block text-sm text-text-muted">{f.note}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                <ProvenanceNote doc={d} section="facilities" />
              </SideSection>
            )}

            {texts.accessibility && (
              <SideSection id="accessibility" title={t("temple.accessibility")}>
                <Paragraphs text={texts.accessibility} lang={contentLang} />
                <ProvenanceNote doc={d} section="accessibility" />
              </SideSection>
            )}

            {d.links.officialWebsite && (
              <SideSection id="links" title={t("temple.officialLinks")}>
                <a
                  href={d.links.officialWebsite}
                  target="_blank"
                  rel="noopener noreferrer external"
                  className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("temple.officialWebsite")} <span aria-hidden="true">&nbsp;↗</span>
                </a>
                <ProvenanceNote doc={d} section="links" />
              </SideSection>
            )}

            <SideSection id="sources" title={t("temple.sources")}>
              <ul className="flex flex-col gap-2 text-sm">
                {d.sources.map((s) => (
                  <li key={s.key}>
                    {s.url ? (
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline-offset-2 hover:underline"
                      >
                        {s.title}
                      </a>
                    ) : (
                      s.title
                    )}
                    <span className="block text-text-muted">
                      {t(`sourceType.${s.type}` as MessageKey)} · {formatDate(s.capturedAt, locale)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-border pt-3 text-xs text-text-muted">
                {t("temple.lastPublished", { date: formatDate(temple.publishedAt, locale) })}
              </p>
            </SideSection>

            {d.gates.length > 0 && (
              <SideSection id="gates" title={t("temple.gates")}>
                <ul className="flex flex-col gap-3">
                  {d.gates.map((g) => (
                    <li
                      key={g.key}
                      className="flex flex-col gap-1 border-b border-border pb-3 last:border-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{g.name}</span>
                        <Badge tone={g.accessible ? "success" : "neutral"}>
                          {g.accessible ? t("temple.stepFree") : t("temple.hasSteps")}
                        </Badge>
                      </div>
                      {g.note && <p className="text-sm text-text-muted">{g.note}</p>}
                    </li>
                  ))}
                </ul>
                <ProvenanceNote doc={d} section="gates" />
              </SideSection>
            )}
          </aside>
        </div>
      </article>
    </TempleLiveProvider>
  );
}
