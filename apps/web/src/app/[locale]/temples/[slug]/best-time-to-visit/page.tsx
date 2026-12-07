import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { BestTimeToVisit } from "@mds/contracts";
import { INTL_LOCALE, type Locale, type MessageKey, type Translator } from "@mds/i18n";
import { formatDate, formatTime } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { languageAlternates, stateName } from "@/lib/locale";
import { getBestTime } from "@/lib/planning";

// Rendered per request (CSP nonce, ADR-043); the facts are cached by fetch for an hour.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const path = (slug: string) => `/temples/${slug}/best-time-to-visit`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { t, lp, locale } = await getI18n();
  const b = await getBestTime(slug, locale).catch(() => null);
  if (!b) return { title: t("temple.notFoundTitle"), robots: { index: false } };
  const title = t("bestTime.metaTitle", { name: b.temple.name });
  const description = t("bestTime.metaDescription", { name: b.temple.name, city: b.temple.city });
  return {
    title,
    description,
    alternates: { canonical: lp(path(slug)), languages: languageAlternates(path(slug)) },
    robots: b.temple.bookingMode === "DEMO" ? { index: false, follow: false } : undefined,
    openGraph: { title, description },
  };
}

function dayLabel(t: Translator, days: number[]): string {
  if (days.length === 7) return t("day.everyDay");
  return [...days]
    .sort((a, b) => a - b)
    .map((d) => t(`day.${d}` as MessageKey))
    .join(", ");
}

const hour = (h: number) => formatTime(`${String(h).padStart(2, "0")}:00`);

/** The summary sentence, used both as the page's lead and as the FAQ answer. */
function summary(b: BestTimeToVisit, t: Translator): string {
  if (!b.crowd) return t("bestTime.introNone", { name: b.temple.name });
  const at = (x: { weekday: number; hour: number }) =>
    `${t(`weekday.${x.weekday}` as MessageKey)} ${hour(x.hour)}`;
  return t("bestTime.introCrowd", {
    weeks: b.crowd.weeks,
    name: b.temple.name,
    times: b.crowd.quietest.slice(0, 3).map(at).join(", "),
    busy: b.crowd.busiest.map(at).join(", "),
  });
}

export default async function BestTimePage({ params }: Props) {
  const { slug } = await params;
  const { t, lp, locale } = await getI18n();
  const b = await getBestTime(slug, locale);
  if (!b) notFound();
  const name = b.temple.name;
  const isDemo = b.temple.bookingMode === "DEMO";
  const sim = b.crowd?.dataClass === "SIMULATED";
  const monthName = (m: number) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(2027, m - 1, 1)),
    );
  const weekdayDate = (iso: string) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(`${iso}T00:00:00Z`));
  const lead = summary(b, t);
  const maxWait = Math.max(1, ...(b.crowd?.byWeekday.map((d) => d.p50) ?? [1]));

  return (
    <>
      {!isDemo && (
        <script
          type="application/ld+json"
          nonce={(await headers()).get("x-nonce") ?? undefined}
          dangerouslySetInnerHTML={{ __html: faqJsonLd(b, t, lead, locale) }}
        />
      )}
      <section className="border-b border-border bg-brand text-on-brand">
        <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-3 px-4 py-10 sm:px-6 lg:px-10">
          <nav aria-label="Breadcrumb" className="text-sm text-on-brand-muted">
            <ol className="flex flex-wrap gap-1.5">
              <li>
                <Link href={lp("/temples")} className="hover:underline">
                  {t("web.navTemples")}
                </Link>
                <span aria-hidden="true"> ›</span>
              </li>
              <li>
                <Link href={lp(`/temples/${slug}`)} className="hover:underline">
                  {name}
                </Link>
                <span aria-hidden="true"> ›</span>
              </li>
              <li aria-current="page">{t("bestTime.crumb")}</li>
            </ol>
          </nav>
          <h1 className="font-serif text-3xl font-bold leading-tight sm:text-5xl">
            {t("bestTime.title", { name })}
          </h1>
          <p className="text-on-brand-muted">
            {b.temple.city}, {stateName(b.temple.stateCode, locale)}
          </p>
          <p className="max-w-4xl text-lg" data-testid="best-time-lead">
            {lead}
            {sim && (
              <span className="ml-2 rounded border border-accent px-1.5 text-sm font-semibold text-accent">
                {t("trip.simulated")}
              </span>
            )}
          </p>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-[96rem] gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:px-10">
        <div className="flex min-w-0 flex-col gap-6">
          <Card id="timings" title={t("bestTime.timingsTitle")}>
            {b.timings.length ? (
              <table className="w-full text-left">
                <tbody>
                  {b.timings.map((r, i) => (
                    <tr key={i} className="border-b border-border/60 last:border-0">
                      <th scope="row" className="py-2 pr-4 font-semibold">
                        {r.label}
                        <span className="block text-sm font-normal text-text-muted">
                          {dayLabel(t, r.days)}
                        </span>
                      </th>
                      <td className="py-2">
                        {formatTime(r.opens)} – {formatTime(r.closes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>{t("bestTime.timingsNone", { name })}</p>
            )}
            {b.timingsNote && <p className="mt-3 text-text-muted">{b.timingsNote}</p>}
          </Card>

          {b.crowd && (
            <Card id="calm" title={t("bestTime.calmTitle")}>
              <div className="grid gap-6 md:grid-cols-2">
                {(["quietest", "busiest"] as const).map((k) => (
                  <table key={k} className="w-full text-left">
                    <caption className="mb-2 text-left font-semibold">{t(`bestTime.${k}`)}</caption>
                    <thead>
                      <tr className="text-sm text-text-muted">
                        <th scope="col" className="pb-1">
                          {t("bestTime.colDay")}
                        </th>
                        <th scope="col" className="pb-1">
                          {t("bestTime.colTime")}
                        </th>
                        <th scope="col" className="pb-1">
                          {t("bestTime.colWait")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {b.crowd![k].map((x) => (
                        <tr key={`${x.weekday}-${x.hour}`} className="border-t border-border/60">
                          <td className="py-1.5">{t(`weekday.${x.weekday}` as MessageKey)}</td>
                          <td className="py-1.5">{hour(x.hour)}</td>
                          <td className="py-1.5">{t("bestTime.waitRange", { p50: x.p50, p90: x.p90 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}
              </div>
              <h3 className="mt-6 mb-2 font-semibold">{t("bestTime.byDay")}</h3>
              <ul className="flex flex-col gap-1.5">
                {b.crowd.byWeekday.map((d) => (
                  <li
                    key={d.weekday}
                    className="grid grid-cols-[3.5rem_minmax(0,1fr)_5rem] items-center gap-3"
                  >
                    <span>{t(`weekday.${d.weekday}` as MessageKey)}</span>
                    <span className="h-3 rounded-full bg-surface-muted">
                      <span
                        className="block h-3 rounded-full bg-accent"
                        style={{ width: `${Math.max(4, (d.p50 / maxWait) * 100)}%` }}
                      />
                    </span>
                    <span className="text-sm">{t("bestTime.minutes", { n: d.p50 })}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-text-muted">
                {t("bestTime.calmBasis", { weeks: b.crowd.weeks })}
                {sim && ` ${t("trip.simulated")}.`}
              </p>
            </Card>
          )}

          {b.nextDays.length > 0 && (
            <Card id="next" title={t("bestTime.nextTitle")}>
              <ul className="flex flex-col gap-3">
                {b.nextDays.map((d) => (
                  <li key={d.date} className="flex flex-wrap items-center gap-2">
                    <span className="min-w-56 font-semibold">{weekdayDate(d.date)}</span>
                    {d.hours.map((h) => (
                      <span
                        key={h.hour}
                        className="rounded-full bg-success/10 px-3 py-1 text-sm font-semibold"
                      >
                        {hour(h.hour)} ·{" "}
                        {h.lo === h.hi
                          ? t("trip.waitOne", { n: h.lo })
                          : t("trip.wait", { lo: h.lo, hi: h.hi })}
                      </span>
                    ))}
                    {d.festival && (
                      <span className="rounded-full border border-danger/40 px-3 py-1 text-sm font-semibold text-danger">
                        ⚠ {d.festival}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-text-muted">
                {t("bestTime.nextNote")}
                {b.nextDays.some((d) => d.dataClass === "SIMULATED") && ` ${t("trip.simulated")}.`}
              </p>
            </Card>
          )}

          <Card id="festivals" title={t("bestTime.festTitle")}>
            {b.festivals.length ? (
              <>
                <p className="mb-4">{t("bestTime.festIntro", { name })}</p>
                {b.busyMonths.length > 0 && (
                  <p className="mb-4 font-semibold">
                    {t("bestTime.busyMonths", { months: b.busyMonths.map(monthName).join(", ") })}
                  </p>
                )}
                <ul className="flex flex-col gap-3">
                  {b.festivals.map((f) => (
                    <li key={`${f.key}-${f.startsOn}`} className="rounded-xl border border-border/70 p-4">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {f.name}
                        {f.busy && (
                          <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-bold text-danger">
                            {t("bestTime.busy")}
                          </span>
                        )}
                      </p>
                      <p className="text-text-muted">
                        {f.startsOn === f.endsOn
                          ? formatDate(f.startsOn, locale)
                          : `${formatDate(f.startsOn, locale)} – ${formatDate(f.endsOn, locale)}`}
                      </p>
                      {f.note && <p className="mt-1 text-sm">{f.note}</p>}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>{t("bestTime.festNone", { name })}</p>
            )}
          </Card>

          {b.visitingTips && (
            <Card id="tips" title={t("bestTime.tipsTitle")}>
              <p className="whitespace-pre-line">{b.visitingTips}</p>
            </Card>
          )}
          <p className="text-sm text-text-muted">
            {t("bestTime.sourceNote", { date: formatDate(b.generatedAt, locale) })}
          </p>
        </div>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-24 lg:self-start">
          <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-surface p-5 shadow-card">
            <h2 className="text-xl font-bold">{t("bestTime.planTitle")}</h2>
            <Link
              href={lp(`/trip-planner?temples=${slug}`)}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 text-center font-semibold text-on-primary hover:brightness-95"
            >
              {t("bestTime.planTrip", { name })}
            </Link>
            <Link
              href={lp(`/narad?temple=${slug}&q=${encodeURIComponent(t("bestTime.faqWhen", { name }))}`)}
              className="inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-border px-5 font-semibold hover:border-primary"
            >
              {t("bestTime.askNarad")}
            </Link>
            <Link
              href={lp(`/temples/${slug}`)}
              className="inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-border px-5 font-semibold hover:border-primary"
            >
              {t("bestTime.templePage")}
            </Link>
            {b.temple.officialWebsite && (
              <a
                href={b.temple.officialWebsite}
                target="_blank"
                rel="noopener noreferrer external"
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border-2 border-border px-5 font-semibold hover:border-primary"
              >
                {t("trip.officialSite")} <span aria-hidden="true">↗</span>
                <span className="sr-only"> {t("narad.newTab")}</span>
              </a>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

function Card({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section
      aria-labelledby={`${id}-h`}
      className="rounded-2xl border border-border/70 bg-surface p-5 shadow-card sm:p-6"
    >
      <h2 id={`${id}-h`} className="mb-4 text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** FAQPage structured data from the same facts as the page (no extra claims). */
function faqJsonLd(b: BestTimeToVisit, t: Translator, lead: string, locale: Locale): string {
  const name = b.temple.name;
  const timings = b.timings.length
    ? b.timings
        .map((r) => `${r.label} (${dayLabel(t, r.days)}): ${formatTime(r.opens)} – ${formatTime(r.closes)}`)
        .join("; ")
    : t("bestTime.timingsNone", { name });
  const busy = b.festivals.filter((f) => f.busy).slice(0, 6);
  const qa = [
    [t("bestTime.faqWhen", { name }), lead],
    [t("bestTime.faqTimings", { name }), timings],
    ...(busy.length
      ? [
          [
            t("bestTime.faqBusy", { name }),
            t("bestTime.faqBusyAnswer", {
              list: busy.map((f) => `${f.name} (${formatDate(f.startsOn, locale)})`).join(", "),
            }),
          ],
        ]
      : []),
  ];
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: locale,
    mainEntity: qa.map(([q, a]) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
