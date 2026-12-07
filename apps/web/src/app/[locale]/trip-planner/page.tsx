import type { Metadata } from "next";
import Link from "next/link";
import type { TripPlan, TripStop, TripWarning } from "@mds/contracts";
import { INTL_LOCALE, type Locale, type Translator } from "@mds/i18n";
import { Alert, EmptyState } from "@mds/ui-web";
import { type PickerTemple, TripPicker } from "@/components/trip-picker";
import { CatalogUnavailableError } from "@/lib/catalog";
import { istToday } from "@/lib/festivals";
import { formatDate, formatTime } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { languageAlternates, stateName } from "@/lib/locale";
import { allTemples, getTripPlan, type PlanResult } from "@/lib/planning";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;
const SLUG = /^[a-z0-9-]{1,120}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const { t, lp } = await getI18n();
  const sp = await searchParams;
  return {
    title: t("trip.metaTitle"),
    description: t("trip.metaDescription"),
    alternates: { canonical: lp("/trip-planner"), languages: languageAlternates("/trip-planner") },
    // Individual plans are personal and endless; only the empty planner is for search engines.
    robots: Object.keys(sp).length ? { index: false, follow: true } : undefined,
  };
}

function slugsFrom(sp: Record<string, string | string[] | undefined>): string[] {
  const raw = [
    ...(Array.isArray(sp.t) ? sp.t : sp.t ? [sp.t] : []),
    ...(typeof sp.temples === "string" ? sp.temples.split(",") : []),
  ];
  return [...new Set(raw.map((s) => s.trim()).filter((s) => SLUG.test(s)))].slice(0, 5);
}

const addDays = (d: string, n: number) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default async function TripPlannerPage({ searchParams }: { searchParams: SP }) {
  const { t, lp, locale } = await getI18n();
  const sp = await searchParams;
  const today = istToday();
  const chosen = slugsFrom(sp);
  const from = typeof sp.from === "string" && DATE.test(sp.from) ? sp.from : null;
  const to = typeof sp.to === "string" && DATE.test(sp.to) ? sp.to : null;

  let temples: PickerTemple[] = [];
  let unavailable = false;
  try {
    temples = (await allTemples()).map((x) => ({
      slug: x.slug,
      name: x.name,
      place: `${x.city}, ${stateName(x.stateCode, locale)}`,
      demo: x.bookingMode === "DEMO",
    }));
  } catch (e) {
    if (!(e instanceof CatalogUnavailableError)) throw e;
    unavailable = true;
  }

  const submitted = from !== null || "t" in sp;
  let result: PlanResult | null = null;
  if (submitted && chosen.length && from)
    result = await getTripPlan({ temples: chosen, from, to: to ?? undefined, locale });

  return (
    <>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-3 px-4 py-10 sm:px-6 lg:px-10">
          <h1 className="font-serif text-3xl font-bold leading-tight sm:text-5xl">{t("trip.title")}</h1>
          <p className="max-w-3xl text-lg text-text-muted">{t("trip.subtitle")}</p>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-[96rem] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:px-10">
        <aside className="flex flex-col gap-4">
          <form
            method="get"
            action={lp("/trip-planner")}
            id="trip-form"
            className="flex flex-col gap-5 rounded-2xl border border-border/70 bg-surface p-5 shadow-card lg:sticky lg:top-24"
          >
            {unavailable ? (
              <Alert tone="error">{t("trip.unavailable")}</Alert>
            ) : (
              <TripPicker temples={temples} chosen={chosen} />
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <label className="flex flex-col gap-1.5 font-semibold">
                {t("trip.from")}
                <input
                  type="date"
                  name="from"
                  required
                  min={today}
                  defaultValue={from ?? addDays(today, 1)}
                  className="min-h-12 rounded-xl border border-border bg-surface px-3 font-normal"
                />
              </label>
              <label className="flex flex-col gap-1.5 font-semibold">
                {t("trip.to")}
                <input
                  type="date"
                  name="to"
                  min={today}
                  defaultValue={to ?? ""}
                  aria-describedby="trip-to-hint"
                  className="min-h-12 rounded-xl border border-border bg-surface px-3 font-normal"
                />
              </label>
            </div>
            <p id="trip-to-hint" className="-mt-3 text-sm text-text-muted">
              {t("trip.toHint")}
            </p>
            <button
              type="submit"
              className="min-h-13 rounded-xl bg-primary px-6 text-lg font-bold text-on-primary hover:brightness-95"
            >
              {t("trip.submit")}
            </button>
          </form>
          <section
            aria-labelledby="how-heading"
            className="rounded-2xl border border-border/70 bg-surface p-5 text-sm"
          >
            <h2 id="how-heading" className="mb-2 text-lg font-bold">
              {t("trip.howTitle")}
            </h2>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-text-muted">
              <li>{t("trip.how1")}</li>
              <li>{t("trip.how2")}</li>
              <li>{t("trip.how3")}</li>
            </ul>
          </section>
        </aside>

        <section aria-labelledby="plan-heading" className="flex min-w-0 flex-col gap-5">
          <h2 id="plan-heading" className="text-2xl font-bold">
            {t("trip.resultTitle")}
          </h2>
          {!submitted && <EmptyState>{t("trip.empty")}</EmptyState>}
          {submitted && !chosen.length && <Alert tone="error">{t("trip.needTemple")}</Alert>}
          {result && !result.ok && (
            <Alert tone="error">
              {t(result.reason === "invalid" ? "trip.badDates" : "trip.unavailable")}
            </Alert>
          )}
          {result?.ok && <PlanView plan={result.plan} t={t} lp={lp} locale={locale} />}
        </section>
      </div>
    </>
  );
}

function PlanView({
  plan,
  t,
  lp,
  locale,
}: {
  plan: TripPlan;
  t: Translator;
  lp: (p: string) => string;
  locale: Locale;
}) {
  const names = new Map(
    plan.days.flatMap((d) => d.stops.map((s) => [s.temple.slug, s.temple.name] as const)),
  );
  const day = (iso: string) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(`${iso}T00:00:00Z`));
  // Narad ji reads English dates ("10 March") in any language.
  const start = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${plan.from}T00:00:00Z`),
  );
  const narad = `Plan a trip to ${[...names.values()].join(", ")} from ${start} for ${plan.days.length} days`;
  // Each warning once (the same festival can be on two stops of one day).
  const warnings = plan.warnings.filter(
    (w, i, all) =>
      all.findIndex((x) => x.code === w.code && x.temple === w.temple && x.date === w.date) === i,
  );

  return (
    <div className="flex flex-col gap-5" data-testid="trip-plan">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-brand px-5 py-4 text-on-brand">
        <p className="text-lg font-bold">
          {plan.days.length === 1
            ? t("trip.summaryOne", { from: formatDate(plan.from, locale) })
            : t("trip.summary", {
                days: plan.days.length,
                from: formatDate(plan.from, locale),
                to: formatDate(plan.to, locale),
              })}
        </p>
        {plan.totalKmApprox > 0 && (
          <p className="text-on-brand-muted">{t("trip.summaryKm", { km: plan.totalKmApprox })}</p>
        )}
        {plan.spareDays > 0 && (
          <p className="text-on-brand-muted">{t("trip.spare", { count: plan.spareDays })}</p>
        )}
      </div>

      {(warnings.length > 0 || plan.unknown.length > 0) && (
        <ul className="flex flex-col gap-2">
          {plan.unknown.length > 0 && (
            <li>
              <Alert>{t("trip.warnUnknown")}</Alert>
            </li>
          )}
          {warnings.map((w, i) => (
            <li key={i}>
              <Alert tone={w.code === "BUSY_FESTIVAL" || w.code === "NOT_ENOUGH_DAYS" ? "error" : "info"}>
                {warningText(w, t, names, locale)}
              </Alert>
            </li>
          ))}
        </ul>
      )}

      <ol className="flex flex-col gap-5">
        {plan.days.map((d, i) => (
          <li key={d.date}>
            <article
              aria-labelledby={`day-${i}`}
              className="overflow-hidden rounded-2xl border border-border/70 bg-surface shadow-card"
            >
              <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border/70 bg-accent-soft px-5 py-3">
                <h3 id={`day-${i}`} className="text-xl font-bold">
                  {t("trip.day", { n: i + 1 })}
                </h3>
                <p className="font-medium text-text-muted">{day(d.date)}</p>
                {d.beyondRequested && (
                  <span className="rounded-full border border-danger/40 px-2.5 py-0.5 text-xs font-semibold text-danger">
                    {t("trip.extraDay")}
                  </span>
                )}
              </header>
              <div className="flex flex-col gap-4 p-5">
                {d.travel && (
                  <div className="rounded-xl border border-dashed border-border p-4">
                    <p className="font-semibold">{t("trip.travelDay")}</p>
                    <p className="text-text-muted">
                      {t("trip.travelDayText", {
                        from: d.travel.fromName,
                        to: d.stops[0]?.temple.name ?? plan.days[i + 1]?.stops[0]?.temple.name ?? "",
                        km: d.travel.roadKmApprox,
                        hours: d.travel.hoursApprox,
                      })}
                    </p>
                  </div>
                )}
                {d.stops.map((s) => (
                  <Stop key={s.temple.slug} s={s} t={t} lp={lp} locale={locale} />
                ))}
              </div>
            </article>
          </li>
        ))}
      </ol>

      <p className="text-sm text-text-muted">{t("trip.estimateNote")}</p>
      <div className="flex flex-wrap gap-3">
        <Link
          href={lp(`/narad?q=${encodeURIComponent(narad)}`)}
          className="inline-flex min-h-12 items-center rounded-xl border-2 border-border px-5 font-semibold hover:border-primary"
        >
          {t("trip.askNarad")}
        </Link>
        <a
          href="#trip-form"
          className="inline-flex min-h-12 items-center rounded-xl border-2 border-border px-5 font-semibold hover:border-primary"
        >
          {t("trip.change")}
        </a>
      </div>
    </div>
  );
}

function Stop({
  s,
  t,
  lp,
  locale,
}: {
  s: TripStop;
  t: Translator;
  lp: (p: string) => string;
  locale: Locale;
}) {
  const hour = (h: number) => formatTime(`${String(h).padStart(2, "0")}:00`);
  const sim = s.calmer.dataClass === "SIMULATED";
  const big = s.festivals.filter((f) => f.busy || f.atTemple);
  return (
    <section className="flex flex-col gap-3 border-l-4 border-accent pl-4">
      {s.travel && (
        <p className="text-sm text-text-muted">
          <span aria-hidden="true">↓ </span>
          {s.travel.km < 3
            ? t("trip.legLocal", { from: s.travel.fromName })
            : t("trip.leg", {
                from: s.travel.fromName,
                km: s.travel.roadKmApprox,
                hours: s.travel.hoursApprox,
              })}
        </p>
      )}
      <div>
        <h4 className="text-lg font-bold">
          <Link href={lp(`/temples/${s.temple.slug}`)} className="hover:underline">
            {s.temple.name}
          </Link>
        </h4>
        <p className="text-text-muted">
          {s.temple.city}, {stateName(s.temple.stateCode, locale)}
        </p>
      </div>
      <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <dt className="font-semibold">{t("trip.open")}</dt>
        <dd>
          {s.opening.length ? (
            <ul className="flex flex-col gap-0.5">
              {s.opening.map((o, i) => (
                <li key={i}>
                  <span className="font-medium">
                    {formatTime(o.opens)}–{formatTime(o.closes)}
                  </span>{" "}
                  <span className="text-text-muted">· {o.label}</span>
                </li>
              ))}
            </ul>
          ) : (
            t("trip.timingsUnknown")
          )}
          {s.timingsNote && <span className="block text-sm text-text-muted">{s.timingsNote}</span>}
        </dd>
        <dt className="font-semibold">{t("trip.calmer")}</dt>
        <dd>
          {s.calmer.hours.length ? (
            <>
              <ul className="flex flex-wrap gap-2">
                {s.calmer.hours.map((h) => (
                  <li key={h.hour} className="rounded-full bg-success/10 px-3 py-1 text-sm font-semibold">
                    {hour(h.hour)} ·{" "}
                    {h.lo === h.hi ? t("trip.waitOne", { n: h.lo }) : t("trip.wait", { lo: h.lo, hi: h.hi })}
                  </li>
                ))}
              </ul>
              <span className="mt-1 block text-sm text-text-muted">
                {t(s.calmer.basis === "FORECAST" ? "trip.calmerForecast" : "trip.calmerPattern")}
                {sim && (
                  <span className="ml-2 rounded border border-danger/40 px-1.5 font-semibold text-danger">
                    {t("trip.simulated")}
                  </span>
                )}
              </span>
            </>
          ) : (
            <span className="text-text-muted">{t("trip.noCrowd")}</span>
          )}
        </dd>
      </dl>
      {big.map((f) => (
        <p
          key={f.key}
          className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm font-semibold"
        >
          <span aria-hidden="true">⚠ </span>
          {t("trip.festival", { name: f.name })}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {(s.booking.mode === "NATIVE" || s.booking.mode === "DEMO") &&
          (s.booking.slots.length ? (
            s.booking.slots.map((x) => (
              <Link
                key={x.slotId}
                href={lp(`/book?slot=${x.slotId}`)}
                className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-semibold text-on-primary hover:brightness-95"
              >
                {t("trip.bookHere", { time: formatTime(x.localStart) })}
              </Link>
            ))
          ) : (
            <span className="text-sm text-text-muted">{t("trip.bookNoSlots")}</span>
          ))}
        {s.booking.mode === "EXTERNAL_OFFICIAL" && s.booking.officialUrl && (
          <a
            href={s.booking.officialUrl}
            target="_blank"
            rel="noopener noreferrer external"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 font-semibold text-on-primary hover:brightness-95"
          >
            {t("trip.bookOfficial")} <span aria-hidden="true">↗</span>
            <span className="sr-only"> {t("narad.newTab")}</span>
          </a>
        )}
        {s.booking.mode === "INFO_ONLY" && (
          <>
            <span className="text-sm text-text-muted">{t("trip.infoOnly")}</span>
            {s.booking.officialUrl && (
              <a
                href={s.booking.officialUrl}
                target="_blank"
                rel="noopener noreferrer external"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-border px-4 font-semibold hover:border-primary"
              >
                {t("trip.officialSite")} <span aria-hidden="true">↗</span>
                <span className="sr-only"> {t("narad.newTab")}</span>
              </a>
            )}
          </>
        )}
        <Link
          href={lp(`/temples/${s.temple.slug}/best-time-to-visit`)}
          className="inline-flex min-h-11 items-center rounded-xl border-2 border-border px-4 font-semibold hover:border-primary"
        >
          {t("trip.bestTime")}
        </Link>
      </div>
    </section>
  );
}

function warningText(w: TripWarning, t: Translator, names: Map<string, string>, locale: Locale): string {
  const temple = w.temple ? (names.get(w.temple) ?? w.temple) : "";
  const date = w.date ? formatDate(w.date, locale) : "";
  switch (w.code) {
    case "NOT_ENOUGH_DAYS":
      return t("trip.warnNotEnough", { days: w.detail ?? "" });
    case "CLOSED_MOVED":
      return t("trip.warnClosed", { temple, date });
    case "BUSY_FESTIVAL":
      return t("trip.warnFestival", { temple, date, festival: w.detail ?? "" });
    case "LONG_JOURNEY":
      return t("trip.warnLong", { date });
    case "DEMO_TEMPLE":
      return t("trip.warnDemo", { temple });
  }
}
