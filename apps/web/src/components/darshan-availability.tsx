"use client";

import type {
  AvailabilityCalendar,
  AvailabilityDay,
  DayAvailability,
  PublicDarshanTypes,
  PublicPause,
  Recommendations,
} from "@mds/contracts";
import { formatRupees, INTL_LOCALE, type Locale, type MessageKey } from "@mds/i18n";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import { formatDateTime, formatTime } from "@/lib/format";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";
import { classLabel } from "./provenance-badge";
import { useTempleLive } from "./temple-live";

type Load<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };
type DayState = AvailabilityDay["state"];

const fmts = new Map<string, Intl.DateTimeFormat>();
function dateFmt(locale: Locale, long: boolean): Intl.DateTimeFormat {
  const key = `${locale}:${long}`;
  let f = fmts.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      weekday: long ? "long" : "short",
      day: "numeric",
      month: long ? "long" : "short",
      timeZone: "UTC",
    });
    fmts.set(key, f);
  }
  return f;
}
const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Text + shape carry the meaning; colour only reinforces it (WCAG 1.4.1). */
const STATE_STYLE: Record<DayState, { cls: string; mark: string }> = {
  AVAILABLE: { cls: "border-success/40 bg-success/10 text-text", mark: "●" },
  FILLING_FAST: { cls: "border-warning/50 bg-warning/10 text-text", mark: "◐" },
  FULL: { cls: "border-border bg-surface-muted text-text-muted", mark: "○" },
  CLOSED: { cls: "border-border bg-surface-muted text-text-muted", mark: "✕" },
  NO_SLOTS: { cls: "border-border bg-surface text-text-muted", mark: "–" },
};

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  // Always revalidate (cheap 304s via ETag): availability must never be served stale from the browser cache.
  const res = await fetch(`${API_URL}/v1/catalog/${path}`, {
    signal,
    cache: "no-cache",
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

/**
 * Live darshan availability, fetched in the browser so it is never served from a cached page (ADR-003).
 * Shows remaining-capacity buckets only; it says nothing about crowd levels.
 */
export function DarshanAvailability({ slug, isDemo }: { slug: string; isDemo: boolean }) {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const [types, setTypes] = useState<Load<PublicDarshanTypes["items"]>>({ status: "loading" });
  const [typeId, setTypeId] = useState<string | null>(null);
  const [calendar, setCalendar] = useState<Load<AvailabilityCalendar>>({ status: "loading" });
  const [date, setDate] = useState<string | null>(null);
  const [day, setDay] = useState<Load<DayAvailability>>({ status: "loading" });
  const [recs, setRecs] = useState<Recommendations | null>(null);
  const [attempt, setAttempt] = useState(0);
  const live = useTempleLive();

  useEffect(() => {
    const ctl = new AbortController();
    setTypes({ status: "loading" });
    getJson<PublicDarshanTypes>(`temples/${slug}/darshan-types?locale=${locale}`, ctl.signal)
      .then((d) => {
        setTypes({ status: "ready", data: d.items });
        setTypeId((cur) => cur ?? d.items[0]?.id ?? null);
      })
      .catch((e: unknown) => {
        if (!ctl.signal.aborted)
          setTypes(
            e instanceof Error && e.message === "404" ? { status: "ready", data: [] } : { status: "error" },
          );
      });
    return () => ctl.abort();
  }, [slug, attempt, locale]);

  useEffect(() => {
    if (!typeId) return;
    const ctl = new AbortController();
    setCalendar({ status: "loading" });
    getJson<AvailabilityCalendar>(`temples/${slug}/darshan-types/${typeId}/calendar`, ctl.signal)
      .then((d) => {
        setCalendar({ status: "ready", data: d });
        const first = d.days.find((x) => x.state === "AVAILABLE" || x.state === "FILLING_FAST") ?? d.days[0];
        setDate(first?.date ?? null);
      })
      .catch(() => !ctl.signal.aborted && setCalendar({ status: "error" }));
    return () => ctl.abort();
  }, [slug, typeId, attempt]);

  useEffect(() => {
    if (!typeId || !date) return;
    const ctl = new AbortController();
    setDay({ status: "loading" });
    getJson<DayAvailability>(`temples/${slug}/darshan-types/${typeId}/availability?date=${date}`, ctl.signal)
      .then((d) => setDay({ status: "ready", data: d }))
      .catch(() => !ctl.signal.aborted && setDay({ status: "error" }));
    return () => ctl.abort();
  }, [slug, typeId, date, attempt]);

  useEffect(() => {
    if (!typeId || !date) return;
    const ctl = new AbortController();
    setRecs(null);
    getJson<Recommendations>(
      `temples/${slug}/darshan-types/${typeId}/recommendations?date=${date}`,
      ctl.signal,
    )
      .then(setRecs)
      .catch(() => undefined); // suggestions are optional; the slot list still works without them
    return () => ctl.abort();
  }, [slug, typeId, date, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (types.status === "ready" && types.data.length === 0) return null;
  // Nothing is shown until we know the temple has darshan types (no empty heading flashes).
  if (types.status === "loading") {
    return (
      <p className="text-sm text-text-muted" aria-live="polite">
        {t("avail.loading")}
      </p>
    );
  }
  const type = types.status === "ready" ? types.data.find((x) => x.id === typeId) : undefined;
  // The live stream is fresher than the day's response; fall back to the latter without it.
  const liveStatus = live?.status.status === "ready" ? live.status.data : null;
  const pause: PublicPause | null = liveStatus
    ? (liveStatus.pause ?? (typeId ? liveStatus.typePauses[typeId] : undefined) ?? null)
    : day.status === "ready"
      ? day.data.pause
      : null;
  const slotLabel = (start: string, end: string) =>
    `${formatTime(start)} – ${formatTime(end === "24:00" ? "00:00" : end)}`;
  const failed = types.status === "error" || calendar.status === "error" || day.status === "error";

  return (
    <section
      id="book"
      aria-labelledby="availability-heading"
      className="min-w-0 scroll-mt-24 rounded-lg border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id="availability-heading" className="text-xl font-semibold">
        {t("avail.title")}
      </h2>
      <p className="mt-1 text-sm text-text-muted">{t("avail.subtitle")}</p>
      {isDemo && <p className="mt-1 text-sm text-text-muted">{t("avail.demoNote")}</p>}
      <noscript>
        <p className="mt-3">{t("avail.noscript")}</p>
      </noscript>

      {failed && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center gap-3 rounded-md border border-danger/40 bg-danger/5 p-3"
        >
          <span>{t("avail.error")}</span>
          <button
            type="button"
            onClick={retry}
            className="min-h-11 rounded-md border border-border bg-surface px-4 font-medium hover:bg-surface-muted"
          >
            {t("avail.retry")}
          </button>
        </div>
      )}

      {types.status === "ready" && types.data.length > 1 && (
        <fieldset className="mt-4 min-w-0">
          <legend className="mb-2 text-sm font-medium">{t("avail.chooseType")}</legend>
          <div className="flex flex-wrap gap-2">
            {types.data.map((x) => (
              <label
                key={x.id}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-4 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40"
              >
                <input
                  type="radio"
                  name="darshan-type"
                  value={x.id}
                  checked={x.id === typeId}
                  onChange={() => setTypeId(x.id)}
                  className="sr-only"
                />
                {x.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {type && (
        <div className="mt-4">
          <h3 className="font-semibold">{type.name}</h3>
          {type.description && <p className="mt-1 text-sm">{type.description}</p>}
          <p className="mt-1 text-sm text-text-muted">
            {t("avail.duration", { minutes: type.durationMinutes })} ·{" "}
            {t("avail.groupSize", { count: type.maxGroupSize })}
            {type.pricePaise > 0 && (
              <> · {t("temple.priceEach", { amount: formatRupees(type.pricePaise, locale) })}</>
            )}
          </p>
        </div>
      )}

      {calendar.status === "ready" && (
        <fieldset className="mt-5 min-w-0">
          <legend className="mb-2 text-sm font-medium">{t("avail.chooseDate")}</legend>
          <div className="relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
            {calendar.data.days.map((d) => {
              const style = STATE_STYLE[d.state];
              const selected = d.date === date;
              return (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setDate(d.date)}
                  className={`flex min-w-[5.5rem] shrink-0 flex-col items-start gap-0.5 rounded-md border px-3 py-2 text-left text-sm ${style.cls} ${
                    selected ? "outline outline-2 outline-offset-1 outline-primary" : ""
                  }`}
                >
                  <span className="font-medium text-text">
                    {dateFmt(locale, false).format(asDate(d.date))}
                  </span>
                  <span>
                    <span aria-hidden="true">{style.mark} </span>
                    {t(`avail.state.${d.state}` as MessageKey)}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {date && day.status === "ready" && day.data.date === date && (
        <div className="mt-4" aria-live="polite">
          <h3 id="slots-heading" className="font-semibold">
            {t("avail.slotsOn", { date: dateFmt(locale, true).format(asDate(date)) })}
          </h3>
          {day.data.note && (
            <p className="mt-2 rounded-md bg-surface-muted p-3 text-sm">
              {t("avail.note", { note: day.data.note })}
            </p>
          )}
          {pause && (
            <p role="status" className="mt-2 rounded-md border border-danger/50 bg-danger/10 p-3 font-medium">
              {pause.until
                ? t("avail.pausedUntil", { reason: pause.reason, until: formatDateTime(pause.until, locale) })
                : t("avail.paused", { reason: pause.reason })}
            </p>
          )}
          {recs && recs.date === date && recs.items.length > 0 && (
            <div className="mt-3 rounded-md border border-primary/30 bg-primary/5 p-3">
              <h4 className="font-semibold">{t("rec.title")}</h4>
              <p className="mt-1 text-xs text-text-muted">
                {recs.basis === "FORECAST"
                  ? t("rec.basis.FORECAST", { class: classLabel(t, recs.basisDataClass ?? "FORECAST") })
                  : recs.basis === "HISTORICAL_PATTERN"
                    ? t("rec.basis.HISTORICAL_PATTERN", {
                        class: classLabel(t, recs.basisDataClass ?? "HISTORICAL"),
                      })
                    : t("rec.basis.BOOKING_LOAD")}
              </p>
              {recs.festival && (
                <p
                  className="mt-2 rounded-md border border-primary/30 bg-surface p-2 text-sm"
                  data-festival={recs.festival.key}
                >
                  <span aria-hidden="true">✦ </span>
                  {t("rec.festival", { festival: recs.festival.names[locale] ?? recs.festival.names.en })}
                </p>
              )}
              <ol className="mt-2 flex flex-col gap-2">
                {recs.items.map((r) => (
                  <li
                    key={r.slotId}
                    className="flex flex-wrap items-center justify-between gap-2"
                    data-recommended-slot={r.slotId}
                  >
                    <span>
                      <span className="font-medium tabular-nums">{slotLabel(r.localStart, r.localEnd)}</span>
                      <span className="block text-sm text-text-muted">
                        {r.reasonCodes
                          .map((c) =>
                            t(
                              `rec.reason.${c.code}` as MessageKey,
                              c.minutes === undefined ? undefined : { minutes: c.minutes },
                            ),
                          )
                          .join(" · ")}
                      </span>
                    </span>
                    {!pause && (
                      <Link
                        href={lp(`/book?slot=${r.slotId}`)}
                        aria-label={t("rec.book", { time: slotLabel(r.localStart, r.localEnd) })}
                        className="inline-flex min-h-10 items-center justify-center rounded-md border border-primary px-3 text-sm font-medium hover:bg-primary/10"
                      >
                        {t("avail.book")}
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {day.data.slots.length === 0 ? (
            <p className="mt-2 text-text-muted">{t("avail.noSlotsDay")}</p>
          ) : (
            <ul
              aria-labelledby="slots-heading"
              className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
            >
              {day.data.slots.map((s) => {
                const style = STATE_STYLE[s.state];
                return (
                  <li
                    key={s.slotId}
                    className={`flex flex-col rounded-md border px-3 py-2 text-sm ${style.cls}`}
                  >
                    <span className="font-medium tabular-nums text-text">
                      {formatTime(s.localStart)} – {formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd)}
                    </span>
                    <span>
                      <span aria-hidden="true">{style.mark} </span>
                      {t(`avail.state.${s.state}` as MessageKey)}
                    </span>
                    {s.state !== "FULL" && !pause && (
                      <Link
                        href={lp(`/book?slot=${s.slotId}`)}
                        aria-label={t("avail.bookSlot", {
                          time: `${formatTime(s.localStart)} – ${formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd)}`,
                        })}
                        className="mt-2 inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-on-primary hover:bg-primary-hover"
                      >
                        {t("avail.book")}
                      </Link>
                    )}
                    {s.state === "FULL" && !pause && (
                      <Link
                        href={lp(`/book?slot=${s.slotId}`)}
                        aria-label={t("avail.waitSlot", {
                          time: `${formatTime(s.localStart)} – ${formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd)}`,
                        })}
                        className="mt-2 inline-flex min-h-10 items-center justify-center rounded-md border border-border bg-surface px-3 text-sm font-medium text-text hover:bg-surface-muted"
                      >
                        {t("avail.wait")}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
