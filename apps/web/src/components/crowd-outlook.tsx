"use client";

import type { CrowdOutlook, OutlookDay, OutlookHour, OutlookLevel } from "@mds/contracts";
import type { Locale, MessageKey, Translator } from "@mds/i18n";
import { waitText } from "@/lib/outlook";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { API_URL } from "@/lib/api";
import { formatDate, formatTime, minutesSince } from "@/lib/format";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";
import { useTempleLive } from "./temple-live";

/**
 * Crowd forecast for devotees (ADR-051): one card that answers "how crowded is it, how long will I wait,
 * when should I go" at a glance, a Popular-Times style chart for the day, seven compact days, the booking
 * action, and the sources folded away. Five states, each shown with words and a shape, never colour alone.
 */

/** Bar and dot colours for the five states (Green, Amber, Orange, Red, Grey). */
export const LEVEL_FILL: Record<OutlookLevel, string> = {
  LOW: "bg-vig-green",
  MODERATE: "bg-vig-yellow",
  HIGH: "bg-vig-orange",
  VERY_HIGH: "bg-vig-red",
  UNKNOWN: "bg-text-muted/40",
};
export const LEVEL_SHAPE: Record<OutlookLevel, string> = {
  LOW: "●",
  MODERATE: "▲",
  HIGH: "◆",
  VERY_HIGH: "■",
  UNKNOWN: "○",
};
const LEVEL_TEXT: Record<OutlookLevel, string> = {
  LOW: "text-vig-green",
  MODERATE: "text-text",
  HIGH: "text-text",
  VERY_HIGH: "text-vig-red",
  UNKNOWN: "text-text-muted",
};

export function LevelDot({ level, className = "" }: { level: OutlookLevel; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-3 w-3 shrink-0 rounded-full ${LEVEL_FILL[level]} ${className}`}
    />
  );
}

export function hourLabel(h: number): string {
  const suffix = h >= 12 && h < 24 ? "PM" : "AM";
  const n = h % 12 === 0 ? 12 : h % 12;
  return `${n} ${suffix}`;
}

export function ago(t: Translator, iso: string, now: number): string {
  const m = minutesSince(iso, now);
  return m < 1
    ? t("crowd.justNow")
    : m < 120
      ? t("crowd.minutesAgo", { minutes: m })
      : t("crowd.hoursAgo", { hours: Math.floor(m / 60) });
}

export function adviceText(t: Translator, o: CrowdOutlook): string {
  const time =
    o.advice === "GO_LATER" ? formatTime(o.bestWindow?.from ?? "00:00") : formatTime(o.opensAt ?? "00:00");
  return t(`outlook.advice.${o.advice}` as MessageKey, { time });
}

/** Where "now" came from and how old it is, in one short line. */
export function sourceLine(t: Translator, o: CrowdOutlook, now: number): string {
  const n = o.now;
  if (n.freshness === "STALE" && n.asOf) {
    const stale = t("outlook.stale", { ago: ago(t, n.asOf, now) });
    // Simulated figures are always called simulated, even when old.
    return n.source === "SIMULATED" ? `${t("outlook.source.SIMULATED")} · ${stale}` : stale;
  }
  const parts = [t(`outlook.source.${n.source}` as MessageKey)];
  if (n.zone) parts.push(t("outlook.zone", { zone: n.zone }));
  if (n.asOf && n.freshness === "FRESH") parts.push(t("outlook.updated", { ago: ago(t, n.asOf, now) }));
  return parts.join(" · ");
}

export function useOutlook(slug: string): { outlook: CrowdOutlook | null; error: boolean } {
  const live = useTempleLive();
  const [outlook, setOutlook] = useState<CrowdOutlook | null>(null);
  const [error, setError] = useState(false);
  // Refresh whenever the live stream brings a new crowd reading, and every five minutes otherwise.
  const stamp = live?.crowd.status === "ready" ? live.crowd.data.generatedAt : "";
  useEffect(() => {
    const ctl = new AbortController();
    const load = () =>
      fetch(`${API_URL}/v1/catalog/temples/${slug}/crowd/outlook`, { signal: ctl.signal, cache: "no-cache" })
        .then((r) =>
          r.ok ? (r.json() as Promise<CrowdOutlook>) : Promise.reject(new Error(String(r.status))),
        )
        .then((d) => {
          setOutlook(d);
          setError(false);
        })
        .catch(() => !ctl.signal.aborted && setError(true));
    void load();
    const id = setInterval(load, 5 * 60_000);
    return () => {
      ctl.abort();
      clearInterval(id);
    };
  }, [slug, stamp]);
  return { outlook, error };
}

export function CrowdOutlookPanel({
  slug,
  bookable,
  officialUrl,
}: {
  slug: string;
  bookable: boolean;
  officialUrl: string | null;
}) {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const live = useTempleLive();
  const now = live?.now ?? Date.now();
  const { outlook: o, error } = useOutlook(slug);
  const [dayIdx, setDayIdx] = useState(0);

  if (!o) {
    return (
      <section
        aria-labelledby="crowd-heading"
        className="rounded-lg border border-border bg-surface p-5 sm:p-6"
      >
        <h2 id="crowd-heading" className="text-2xl">
          {t("outlook.title")}
        </h2>
        <p className="mt-3 text-sm text-text-muted" role={error ? "alert" : undefined}>
          {error ? t("outlook.error") : t("outlook.loading")}
        </p>
      </section>
    );
  }
  const day = o.days[dayIdx] ?? o.days[0]!;
  const lvl = o.now.level;
  const best = o.bestWindow;
  return (
    <section
      aria-labelledby="crowd-heading"
      className="min-w-0 rounded-lg border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id="crowd-heading" className="text-2xl">
        {t("outlook.title")}
      </h2>
      {o.demo && <p className="mt-2 rounded-md bg-warning/10 p-3 text-sm">{t("outlook.howDemo")}</p>}

      {/* 1. Now: level, waiting time, source and age. */}
      <div
        className="mt-4 flex items-start justify-between gap-4"
        aria-live="polite"
        data-testid="outlook-now"
      >
        <div className="min-w-0">
          <p className="text-sm text-text-muted">{t("outlook.current")}</p>
          <p
            className={`mt-1 flex items-center gap-2 text-2xl font-semibold ${LEVEL_TEXT[lvl]}`}
            data-level={lvl}
          >
            <span aria-hidden>{LEVEL_SHAPE[lvl]}</span>
            {t(`outlook.level.${lvl}` as MessageKey)}
          </p>
          <p className="text-sm text-text-muted">{t(`outlook.meaning.${lvl}` as MessageKey)}</p>
          <p className="mt-3 text-sm text-text-muted">{t("outlook.wait")}</p>
          <p className="text-3xl font-bold tabular-nums">
            {o.now.wait ? waitText(t, o.now.wait) : t("outlook.waitUnknown")}
          </p>
          <p className="mt-2 text-xs text-text-muted" data-source={o.now.source}>
            ⓘ {sourceLine(t, o, now)}
          </p>
        </div>
        {lvl !== "UNKNOWN" && <Gauge level={lvl} label={t("outlook.gauge")} />}
      </div>

      {/* 2. What to do, and when. */}
      <div className="mt-4 border-t border-border pt-4">
        <p className="font-semibold">{adviceText(t, o)}</p>
        {o.festivalToday && (
          <p className="mt-1 text-sm">
            {t("outlook.festivalDay", {
              festival: o.festivalToday.names[locale] ?? o.festivalToday.names.en,
            })}
          </p>
        )}
        <div className="mt-3 flex items-start gap-3">
          <span aria-hidden className="text-xl text-vig-green">
            ◷
          </span>
          <div>
            <p className="text-sm text-text-muted">
              {best && best.date !== o.date ? t("outlook.bestTomorrow") : t("outlook.best")}
            </p>
            {best ? (
              <>
                <p className="text-xl font-semibold" data-testid="outlook-best">
                  {formatTime(best.from)} – {formatTime(best.to === "24:00" ? "00:00" : best.to)}
                </p>
                <p className="text-sm text-text-muted">
                  {t("outlook.bestNote")} · {t(`outlook.short.${best.level}` as MessageKey)}
                </p>
              </>
            ) : (
              <p className="text-sm">{t("outlook.bestNone")}</p>
            )}
          </div>
        </div>
      </div>

      {/* 3. The day, hour by hour. */}
      <div className="mt-5 border-t border-border pt-4">
        <h3 className="text-lg font-semibold">
          {t("outlook.dayChart", { day: dayIdx === 0 ? t("outlook.today") : formatDate(day.date, locale) })}
        </h3>
        <HourChart day={day} isToday={dayIdx === 0} hourNow={o.hourNow} t={t} locale={locale} />
      </div>

      {/* 4. Seven days. */}
      <div className="mt-5">
        <h3 className="text-lg font-semibold">{t("outlook.week")}</h3>
        <p className="text-xs text-text-muted">{t("outlook.weekHint")}</p>
        <div className="mt-2 grid grid-cols-7 gap-1.5" role="group" aria-label={t("outlook.week")}>
          {o.days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-pressed={i === dayIdx}
              onClick={() => setDayIdx(i)}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-md border px-1 py-2 text-xs transition-colors ${
                i === dayIdx ? "border-primary bg-primary/10" : "border-border hover:bg-surface-muted"
              }`}
            >
              <span className="font-medium">{weekdayShort(d, locale)}</span>
              <LevelDot level={d.closed ? "UNKNOWN" : d.level} />
              <span>{d.closed ? t("outlook.closed") : t(`outlook.short.${d.level}` as MessageKey)}</span>
              {d.festival && <span aria-hidden>✦</span>}
              <span className="sr-only">
                {formatDate(d.date, locale)}
                {d.festival ? `, ${d.festival.names[locale] ?? d.festival.names.en}` : ""}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 5. Booking. */}
      {bookable ? (
        <Link
          href={lp(`/temples/${slug}?tab=book`)}
          className="mt-5 flex min-h-12 items-center justify-center rounded-md bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover"
        >
          {t("outlook.bookCta")}
        </Link>
      ) : officialUrl ? (
        <a
          href={officialUrl}
          rel="noopener noreferrer"
          target="_blank"
          className="mt-5 flex min-h-12 items-center justify-center rounded-md bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover"
        >
          {t("outlook.officialCta")} ↗
        </a>
      ) : null}

      {/* 6. Sources and limits, folded away. */}
      <details className="mt-5 rounded-md border border-border p-3 text-sm">
        <summary className="cursor-pointer font-medium">{t("outlook.howTitle")}</summary>
        <div className="mt-2 space-y-2 text-text-muted">
          <p>{t("outlook.howNow", { minutes: o.freshnessMinutes })}</p>
          <p>
            {t(`outlook.howBasis.${o.basis.kind}` as MessageKey, {
              date: o.basis.updatedAt ? formatDate(o.basis.updatedAt, locale) : "",
              weeks: o.basis.weeks ?? 0,
            })}
          </p>
          <p>{t("outlook.howLevels", o.thresholds)}</p>
          <p>{t("outlook.howLimits")}</p>
        </div>
      </details>
    </section>
  );
}

function weekdayShort(d: OutlookDay, locale: Locale): string {
  return new Intl.DateTimeFormat(`${locale}-IN`, { weekday: "short", timeZone: "Asia/Kolkata" }).format(
    new Date(`${d.date}T12:00:00+05:30`),
  );
}

/** Semicircle gauge with four bands and a needle; decorative (the words above carry the meaning). */
function Gauge({ level, label }: { level: Exclude<OutlookLevel, "UNKNOWN">; label: string }) {
  const idx = { LOW: 0, MODERATE: 1, HIGH: 2, VERY_HIGH: 3 }[level];
  const angle = Math.PI - (idx + 0.5) * (Math.PI / 4);
  const nx = 50 + 32 * Math.cos(angle);
  const ny = 50 - 32 * Math.sin(angle);
  const arc = (i: number) => {
    const a0 = Math.PI - i * (Math.PI / 4);
    const a1 = Math.PI - (i + 1) * (Math.PI / 4) + 0.04;
    return `M ${50 + 40 * Math.cos(a0)} ${50 - 40 * Math.sin(a0)} A 40 40 0 0 1 ${50 + 40 * Math.cos(a1)} ${50 - 40 * Math.sin(a1)}`;
  };
  return (
    <div className="hidden shrink-0 flex-col items-center sm:flex" aria-hidden>
      <svg viewBox="0 0 100 58" className="h-20 w-32">
        {[
          "var(--color-vig-green)",
          "var(--color-vig-yellow)",
          "var(--color-vig-orange)",
          "var(--color-vig-red)",
        ].map((c, i) => (
          <path key={c} d={arc(i)} stroke={c} strokeWidth="9" fill="none" />
        ))}
        <line x1="50" y1="50" x2={nx} y2={ny} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="50" cy="50" r="4" fill="currentColor" />
      </svg>
      <span className="text-xs text-text-muted">{label}</span>
    </div>
  );
}

/** Popular-Times style bars: reported hours solid, expected hours lighter, a dashed line at "Now". */
export function HourChart({
  day,
  isToday,
  hourNow,
  t,
  locale,
}: {
  day: OutlookDay;
  isToday: boolean;
  hourNow: number;
  t: Translator;
  locale: Locale;
}) {
  const hours = day.hours;
  const max = useMemo(() => Math.max(1, ...hours.map((h) => h.waitMinutes ?? 0)), [hours]);
  if (day.closed) return <p className="mt-3 text-sm">{t("outlook.closed")}</p>;
  if (hours.length === 0 || hours.every((h) => h.waitMinutes === null)) {
    return <p className="mt-3 text-sm text-text-muted">{t("outlook.chartEmpty")}</p>;
  }
  const known = hours.filter((h) => h.waitMinutes !== null);
  const peak = [...known].sort((a, b) => b.waitMinutes! - a.waitMinutes!)[0]!;
  const calm = [...known].sort((a, b) => a.waitMinutes! - b.waitMinutes!)[0]!;
  const summary = t("outlook.chartSummary", { peak: hourLabel(peak.hour), calm: hourLabel(calm.hour) });
  const anyActual = hours.some((h) => h.kind === "ACTUAL");
  return (
    <figure className="mt-3">
      <div className="relative flex h-44 items-end gap-1" role="img" aria-label={summary}>
        {hours.map((h) => (
          <Bar key={h.hour} h={h} max={max} now={isToday && h.hour === hourNow} nowLabel={t("outlook.now")} />
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-[11px] text-text-muted" aria-hidden>
        {hours.map((h) => (
          <span key={h.hour} className="flex-1 text-center">
            {h.hour % 3 === 0 ? hourLabel(h.hour) : ""}
          </span>
        ))}
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
        <span>{summary}</span>
        {anyActual && (
          <span>
            <span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-text" />
            {t("outlook.legendActual")}
          </span>
        )}
        <span>
          <span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-text/40" />
          {t("outlook.legendExpected")}
        </span>
      </figcaption>
      <table className="sr-only">
        <caption>
          {t("outlook.dayChart", { day: isToday ? t("outlook.today") : formatDate(day.date, locale) })}
        </caption>
        <tbody>
          {hours.map((h) => (
            <tr key={h.hour}>
              <th scope="row">{hourLabel(h.hour)}</th>
              <td>
                {t("outlook.hourRow", {
                  time: h.kind === "ACTUAL" ? t("outlook.legendActual") : t("outlook.legendExpected"),
                  level: t(`outlook.short.${h.level}` as MessageKey),
                })}
                {h.waitMinutes !== null ? `, ${t("crowd.fc.minutes", { minutes: h.waitMinutes })}` : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function Bar({ h, max, now, nowLabel }: { h: OutlookHour; max: number; now: boolean; nowLabel: string }) {
  const pct = h.waitMinutes === null ? 6 : Math.max(6, Math.round((h.waitMinutes / max) * 100));
  const faded = h.kind === "EXPECTED" && h.past ? "opacity-35" : h.kind === "EXPECTED" ? "opacity-75" : "";
  return (
    <div
      className="relative flex h-full flex-1 flex-col items-center justify-end"
      data-hour={h.hour}
      data-kind={h.kind}
    >
      {now && (
        <>
          <span className="absolute -top-5 text-xs font-semibold">{nowLabel}</span>
          <span aria-hidden className="absolute inset-y-0 left-1/2 border-l-2 border-dashed border-text/70" />
        </>
      )}
      <div className={`w-full rounded-t-md ${LEVEL_FILL[h.level]} ${faded}`} style={{ height: `${pct}%` }} />
    </div>
  );
}
