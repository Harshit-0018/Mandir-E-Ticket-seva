import type { Metadata } from "next";
import { SaveYatra } from "@/components/yatra";
import { routeCopy } from "@mds/contracts";
import Link from "next/link";
import type { TripPlan, TripStop, TripWarning } from "@mds/contracts";
import { INTL_LOCALE, type Locale, type Translator } from "@mds/i18n";
import { Alert } from "@mds/ui-web";
import { PlannerGhats } from "@/components/planner-ghats";
import { TripActions } from "@/components/trip-actions";
import { type PickerTemple, TripPicker } from "@/components/trip-picker";
import { CatalogUnavailableError } from "@/lib/catalog";
import { istToday } from "@/lib/festivals";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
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
    title: t("trip.smart.name"),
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
    temples = (await allTemples(locale)).map((x) => ({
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
  const time = (v: unknown, fallback: string) =>
    typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback;
  const start = time(sp.start, "06:00");
  const end = time(sp.end, "18:00");
  const pace = sp.pace === "early" || sp.pace === "relaxed" ? sp.pace : "calm";
  const party = typeof sp.party === "string" && /^([1-9]|1\d|20)$/.test(sp.party) ? Number(sp.party) : 1;
  const query = new URLSearchParams({
    temples: chosen.join(","),
    from: from ?? "",
    start,
    end,
    pace,
    party: String(party),
  });
  if (to) query.set("to", to);
  const path = lp("/trip-planner") + "?" + query.toString() + "#itinerary";
  const sample = temples.find((x) => x.demo);
  const field = "min-h-12 w-full min-w-0 rounded-md border border-border bg-surface px-2 font-normal";
  let result: PlanResult | null = null;
  if (submitted && chosen.length && start < end)
    result = from
      ? await getTripPlan({ temples: chosen, from, to: to ?? undefined, locale, start, end, pace, party })
      : { ok: false, reason: "invalid" };

  return (
    <>
      <section>
        <div className="container-page flex flex-col items-center gap-2 pt-9 pb-6 text-center sm:pt-12 sm:pb-8">
          <p className="eyebrow">{t("trip.title")}</p>
          <h1 className="display-title text-4xl leading-tight text-primary sm:text-5xl">
            {t("trip.smart.name")}
          </h1>
          <p className="max-w-2xl text-text-muted sm:text-lg">{t("trip.smart.lead")}</p>
          <Link
            href={lp("/my-yatra")}
            className="inline-flex min-h-12 items-center font-semibold text-primary print:hidden"
          >
            {t("yatra.title")} →
          </Link>
        </div>
      </section>

      <div className="container-page grid items-start gap-6 pb-14 lg:grid-cols-[minmax(0,40fr)_minmax(0,60fr)] xl:gap-9 print:block">
        <aside className="min-w-0 print:hidden">
          <form
            method="get"
            action={lp("/trip-planner") + "#itinerary"}
            id="trip-form"
            key={path}
            className="flex scroll-mt-24 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-sm sm:p-6"
          >
            {unavailable ? (
              <Alert tone="error">{t("trip.unavailable")}</Alert>
            ) : (
              <TripPicker temples={temples} chosen={chosen} />
            )}
            <h2 className="border-t border-border pt-4 text-xl">{t("trip.smart.details")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <label className="flex min-w-0 flex-col justify-between gap-1.5 font-semibold">
                {t("trip.from")}
                <input
                  type="date"
                  name="from"
                  required
                  min={today}
                  defaultValue={from ?? addDays(today, 1)}
                  className={field}
                />
              </label>
              <label className="flex min-w-0 flex-col justify-between gap-1.5 font-semibold">
                {t("trip.to")}
                <input
                  type="date"
                  name="to"
                  min={today}
                  defaultValue={to ?? ""}
                  aria-describedby="trip-to-hint"
                  className={field}
                />
              </label>
            </div>
            <p id="trip-to-hint" className="-mt-3 text-sm text-text-muted">
              {t("trip.toHint")}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(["start", "end"] as const).map((key) => (
                <label key={key} className="flex min-w-0 flex-col justify-between gap-1.5 font-semibold">
                  {t(key === "start" ? "trip.smart.start" : "trip.smart.end")}
                  <input
                    type="time"
                    name={key}
                    required
                    defaultValue={key === "start" ? start : end}
                    className={field}
                  />
                </label>
              ))}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)] gap-3">
              <label className="flex min-w-0 flex-col justify-between gap-1.5 font-semibold">
                {t("trip.smart.party")}
                <input
                  name="party"
                  type="number"
                  required
                  min={1}
                  max={20}
                  defaultValue={party}
                  className={field}
                />
              </label>
              <label className="flex min-w-0 flex-col justify-between gap-1.5 font-semibold">
                {t("trip.smart.pace")}
                <select name="pace" defaultValue={pace} className={field}>
                  {(["calm", "early", "relaxed"] as const).map((x) => (
                    <option key={x} value={x}>
                      {t(`trip.smart.${x}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-sm text-text-muted">{t("trip.smart.hint")}</p>
            <button
              disabled={unavailable}
              type="submit"
              className="min-h-13 rounded-md bg-primary px-6 text-lg font-bold text-on-primary hover:bg-primary-hover"
            >
              {t("trip.submit")}
            </button>
          </form>
        </aside>

        <section
          id="itinerary"
          aria-labelledby="plan-heading"
          className="flex min-w-0 scroll-mt-24 flex-col gap-5"
        >
          <h2 id="plan-heading" className={result?.ok ? "text-3xl" : "sr-only"}>
            {t("trip.resultTitle")}
          </h2>
          {submitted && chosen.length > 0 && start >= end && (
            <Alert tone="error">{t("trip.smart.invalid")}</Alert>
          )}
          {submitted && !chosen.length && <Alert tone="error">{t("trip.needTemple")}</Alert>}
          {result && !result.ok && (
            <Alert tone="error">
              {t(result.reason === "invalid" ? "trip.badDates" : "trip.unavailable")}
            </Alert>
          )}
          {result?.ok ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-primary">
                {[
                  t(`trip.smart.${pace}`),
                  t("trip.smart.party") + " · " + party,
                  formatTime(start) + " – " + formatTime(end) + " IST",
                ].map((x) => (
                  <span key={x} className="rounded-full border border-border bg-surface px-3 py-1.5">
                    {x}
                  </span>
                ))}
              </div>
              <SaveYatra party={party} days={routeCopy(result.plan, 0).days} />
              <TripActions path={path} key={path} />
              <PlanView preferences={query.toString()} plan={result.plan} t={t} lp={lp} locale={locale} />
            </>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
              <div className="bg-surface-muted pt-9 text-center">
                <h3 className="px-5 text-3xl text-primary sm:text-4xl">{t("trip.smart.preview")}</h3>
                <p className="mx-auto mt-2 max-w-md px-5 text-text-muted">{t("trip.empty")}</p>
                <PlannerGhats />
              </div>
              <div className="px-5 py-7 sm:px-9">
                <p className="eyebrow">{t("trip.howTitle")}</p>
                <ol className="mt-4 divide-y divide-border">
                  {(
                    [
                      ["when", "how2"],
                      ["route", "how1"],
                      ["check", "how3"],
                    ] as const
                  ).map(([k, detail], i) => (
                    <li key={k} className="flex gap-4 py-4">
                      <span
                        aria-hidden="true"
                        className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary"
                      >
                        0{i + 1}
                      </span>
                      <div>
                        <h4 className="font-bold">{t(`trip.smart.${k}`)}</h4>
                        <p className="mt-1 text-sm text-text-muted">{t(`trip.${detail}`)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                {sample && (
                  <Link
                    className="mt-2 inline-flex min-h-12 items-center gap-3 font-semibold text-primary underline underline-offset-4"
                    href={lp(`/trip-planner?temples=${sample.slug}&from=${addDays(today, 1)}#itinerary`)}
                  >
                    {t("trip.smart.demo")} <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function PlanView({
  preferences,
  plan,
  t,
  lp,
  locale,
}: {
  preferences: string;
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

  // Each warning once (the same festival can be on two stops of one day).
  const warnings = plan.warnings.filter(
    (w, i, all) =>
      all.findIndex((x) => x.code === w.code && x.temple === w.temple && x.date === w.date) === i,
  );

  return (
    <div className="flex flex-col gap-5" data-testid="trip-plan">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-primary px-5 py-4 text-on-primary">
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
          <p className="text-on-primary/85">{t("trip.summaryKm", { km: plan.totalKmApprox })}</p>
        )}
        {plan.spareDays > 0 && (
          <p className="text-on-primary/85">{t("trip.spare", { count: plan.spareDays })}</p>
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
              className="overflow-hidden rounded-lg border border-border bg-surface"
            >
              <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border bg-surface-muted px-5 py-3">
                <h3 id={`day-${i}`} className="text-xl">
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
                  <div className="rounded-md border border-dashed border-border p-4">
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
      <div className="flex flex-wrap gap-3 print:hidden">
        <Link
          href={lp(`/narad?${preferences}`)}
          className="inline-flex min-h-12 items-center rounded-md border border-border px-5 font-semibold hover:border-primary"
        >
          {t("trip.askNarad")}
        </Link>
        <a
          href="#trip-form"
          className="inline-flex min-h-12 items-center rounded-md border border-border px-5 font-semibold hover:border-primary"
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
  const visit = s.visit;
  const big = s.festivals.filter((f) => f.busy || f.atTemple);
  return (
    <section className="flex flex-col gap-3 border-l-2 border-accent pl-5">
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
      {visit && (
        <div className="rounded-lg border border-border bg-surface-muted p-4">
          {visit.arrive && visit.leaveBy ? (
            <>
              {visit.depart && (
                <p className="mb-3 text-sm">{t("trip.smart.depart", { time: formatTime(visit.depart) })}</p>
              )}
              <p className="eyebrow">{t("trip.smart.arrival")}</p>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <strong className="text-3xl text-primary">{formatTime(visit.arrive)}</strong>
                <span>{t("trip.smart.until", { time: formatTime(visit.leaveBy) })}</span>
              </div>
              <p className="mt-2 text-sm text-text-muted">
                {t(
                  visit.basis === "SLOT"
                    ? "trip.smart.slot"
                    : visit.basis === "OPENING"
                      ? "trip.smart.opening"
                      : s.calmer.basis === "FORECAST"
                        ? "trip.calmerForecast"
                        : "trip.calmerPattern",
                )}
              </p>
              {sim && visit.basis !== "OPENING" && (
                <p className="text-sm font-semibold text-danger">{t("trip.simulated")}</p>
              )}
              {visit.restMinutes > 0 && <p className="mt-2 font-semibold">{t("trip.smart.rest")}</p>}
            </>
          ) : (
            <p className="font-semibold">
              {t(visit.basis === "NO_FIT" ? "trip.smart.noFit" : "trip.timingsUnknown")}
            </p>
          )}
        </div>
      )}
      <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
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
        {visit?.accessibility && (
          <>
            <dt className="font-semibold">{t("trip.smart.access")}</dt>
            <dd className="break-words">{visit.accessibility}</dd>
          </>
        )}
        <dt className="font-semibold">
          {t(s.calmer.hours.length > 1 ? "trip.smart.compare" : "trip.calmer")}
        </dt>
        <dd>
          {s.calmer.hours.length ? (
            <>
              <ul className="grid gap-2">
                {s.calmer.hours.map((h) => (
                  <li
                    key={h.hour}
                    className="flex flex-wrap items-center justify-between gap-1 rounded-md bg-background px-3 py-2 text-sm"
                  >
                    <strong>{hour(h.hour)}</strong>
                    <span>
                      {h.lo === h.hi
                        ? t("trip.waitOne", { n: h.lo })
                        : t("trip.wait", { lo: h.lo, hi: h.hi })}
                    </span>
                  </li>
                ))}
              </ul>
              <span className="mt-1 block text-sm text-text-muted">
                {t(s.calmer.basis === "FORECAST" ? "trip.calmerForecast" : "trip.calmerPattern")}
                {s.calmer.asOf && <> · {formatDateTime(s.calmer.asOf, locale)}</>}
                {s.calmer.confidence !== undefined && (
                  <> · {t("crowd.confidence", { percent: Math.round(100 * s.calmer.confidence) })}</>
                )}
                {sim && (
                  <span className="ml-2 rounded border border-danger/40 px-1.5 font-semibold text-danger">
                    {t("trip.simulated")}
                  </span>
                )}
              </span>
            </>
          ) : (
            <span className="text-text-muted">{t(visit ? "trip.smart.noHours" : "trip.noCrowd")}</span>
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
                className="inline-flex min-h-12 items-center rounded-md bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover"
              >
                {t("trip.bookHere", { time: formatTime(x.localStart) })}
              </Link>
            ))
          ) : (
            <span className="text-sm text-text-muted">
              {t(
                visit?.groupTooLarge ? "trip.smart.group" : visit ? "trip.smart.noSlots" : "trip.bookNoSlots",
              )}
            </span>
          ))}
        {s.booking.mode === "EXTERNAL_OFFICIAL" && s.booking.officialUrl && (
          <a
            href={s.booking.officialUrl}
            target="_blank"
            rel="noopener noreferrer external"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover"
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
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border px-4 font-semibold hover:border-primary"
              >
                {t("trip.officialSite")} <span aria-hidden="true">↗</span>
                <span className="sr-only"> {t("narad.newTab")}</span>
              </a>
            )}
          </>
        )}
        <Link
          href={lp(`/temples/${s.temple.slug}/best-time-to-visit`)}
          className="inline-flex min-h-11 items-center rounded-md border border-border px-4 font-semibold hover:border-primary"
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
