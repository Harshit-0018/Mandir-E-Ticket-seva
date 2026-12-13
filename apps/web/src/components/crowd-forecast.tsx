"use client";

import type { CrowdForecast as Forecast, ForecastCell } from "@mds/contracts";
import { useEffect, useMemo, useState } from "react";
import { API_URL } from "@/lib/api";
import { formatDateTime, formatTime } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n-client";
import { classLabel } from "./provenance-badge";
import { VIG_FILL, VigilanceChip, VigilanceLegend, vigilanceLabel } from "./vigilance";

const CHART_PX = 168;
const TAG = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", te: "te-IN" } as const;
const hourText = (h: number) => formatTime(`${h}:00`).replace(":00", "");

/**
 * Crowd forecast (R3, ADR-042): expected waiting time for every open hour of the next 14 days, with its likely
 * range, warning colour and festival days. Bars carry their minutes in text; a table gives the same figures.
 * Labelled FORECAST (or SIMULATED for demo temples), with the model's measured accuracy. Hidden when the
 * temple has no forecast: we never draw an invented one.
 */
export function CrowdForecast({ slug, standalone = false }: { slug: string; standalone?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const [data, setData] = useState<Forecast | null>(null);
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    fetch(`${API_URL}/v1/catalog/temples/${slug}/crowd/forecast`, { signal: ctl.signal, cache: "no-cache" })
      .then((r) => (r.ok ? (r.json() as Promise<Forecast>) : null))
      .then((d) => setData(d))
      .catch(() => !ctl.signal.aborted && setData(null));
    return () => ctl.abort();
  }, [slug]);

  const days = useMemo(() => {
    const cells = data?.forecast?.value.cells ?? [];
    const by = new Map<string, ForecastCell[]>();
    for (const c of cells) by.set(c.date, [...(by.get(c.date) ?? []), c]);
    return [...by.entries()].map(([date, cs]) => ({ date, cells: cs.sort((a, b) => a.hour - b.hour) }));
  }, [data]);

  const f = data?.forecast;
  if (!f || days.length === 0) return null;
  const selected = days.find((d) => d.date === day) ?? days[0]!;
  const max = Math.max(1, ...f.value.cells.map((c) => c.hi));
  const quiet = [...selected.cells].sort((a, b) => a.p50 - b.p50 || a.hour - b.hour)[0]!;
  const busy = [...selected.cells].sort((a, b) => b.p50 - a.p50 || a.hour - b.hour)[0]!;
  const festival = selected.cells.find((c) => c.festival)?.festival ?? null;
  const today = days[0]!.date;
  const dayLabel = (date: string) => {
    const diff = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
    if (diff === 0) return t("crowd.fc.today");
    if (diff === 1) return t("crowd.fc.tomorrow");
    return new Intl.DateTimeFormat(TAG[locale], { weekday: "short", day: "numeric", timeZone: "UTC" }).format(
      new Date(`${date}T00:00:00Z`),
    );
  };
  const longDay = (date: string) =>
    new Intl.DateTimeFormat(TAG[locale], {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
  const simulated = f.dataClass === "SIMULATED";
  const model = data?.model;
  const cellText = (c: ForecastCell) =>
    t("crowd.fc.hour", {
      time: formatTime(`${c.hour}:00`),
      p50: Math.round(c.p50),
      lo: Math.round(c.lo),
      hi: Math.round(c.hi),
      label: vigilanceLabel(t, c.vigilance),
    });

  return (
    <div
      className={
        standalone
          ? "min-w-0 rounded-lg border border-border bg-surface p-5 sm:p-6"
          : "mt-6 min-w-0 border-t border-border pt-5"
      }
      data-testid="crowd-forecast"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="forecast-heading" className="font-serif text-xl">
          {t("crowd.fc.title")}
        </h3>
        <span
          className={`rounded-sm border px-1.5 py-0.5 text-xs font-medium ${
            simulated ? "border-warning/60 bg-warning/15" : "border-border bg-surface-muted"
          }`}
          data-data-class={f.dataClass}
        >
          {t("crowd.fc.basis", { class: classLabel(t, f.dataClass), time: formatDateTime(f.asOf, locale) })}
        </span>
      </div>
      <p className="mt-1 text-sm text-text-muted">{t("crowd.fc.subtitle")}</p>
      {simulated && (
        <p className="mt-2 rounded-md bg-warning/10 p-3 text-sm">{t("crowd.fc.simulatedHelp")}</p>
      )}
      {f.stale && (
        <p className="mt-2 rounded-md border border-warning/50 p-3 text-sm">{t("crowd.fc.stale")}</p>
      )}

      {/* Day picker: a row of tabs, scrollable on phones. */}
      <div
        role="tablist"
        aria-label={t("crowd.fc.days")}
        className="relative -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1"
      >
        {days.map((d) => {
          const peak = d.cells.reduce((m, c) => (c.p50 > m.p50 ? c : m), d.cells[0]!);
          const fest = d.cells.find((c) => c.festival)?.festival;
          const active = d.date === selected.date;
          return (
            <button
              key={d.date}
              type="button"
              role="tab"
              id={`fc-tab-${d.date}`}
              aria-selected={active}
              aria-controls="fc-panel"
              onClick={() => setDay(d.date)}
              className={`relative flex min-h-12 shrink-0 flex-col items-center justify-center rounded-md border px-3 py-1 text-sm transition-colors ${
                active
                  ? "border-primary bg-primary/10 font-semibold"
                  : "border-border bg-surface hover:bg-surface-muted"
              }`}
            >
              <span className="whitespace-nowrap">{dayLabel(d.date)}</span>
              <span className="mt-0.5 flex items-center gap-1" aria-hidden="true">
                <span className={`inline-block h-1.5 w-6 rounded-full ${VIG_FILL[peak.vigilance]}`} />
                {fest && <span className="text-xs text-primary">✦</span>}
              </span>
              <span className="sr-only">
                {vigilanceLabel(t, peak.vigilance)}
                {fest ? ` · ${fest.names[locale] ?? fest.names.en}` : ""}
              </span>
            </button>
          );
        })}
      </div>

      <div id="fc-panel" role="tabpanel" aria-labelledby={`fc-tab-${selected.date}`} className="mt-3">
        <p className="text-sm font-medium">{longDay(selected.date)}</p>
        {festival && (
          <p
            className="mt-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm"
            data-festival={festival.key}
          >
            <span aria-hidden="true">✦ </span>
            {festival.templeFestival
              ? t("crowd.fc.templeFestival", { festival: festival.names[locale] ?? festival.names.en })
              : t("crowd.fc.festival", { festival: festival.names[locale] ?? festival.names.en })}
          </p>
        )}
        <div className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
          <p data-testid="forecast-quietest">
            {t("crowd.fc.quietest", { time: formatTime(`${quiet.hour}:00`), minutes: Math.round(quiet.p50) })}
          </p>
          <p className="flex flex-wrap items-center gap-2" data-testid="forecast-busiest">
            {t("crowd.fc.busiest", { time: formatTime(`${busy.hour}:00`), minutes: Math.round(busy.p50) })}
            <VigilanceChip v={busy.vigilance} short />
          </p>
        </div>

        {/* Bars: the likely wait, a thin range line, and the minutes written above each bar. */}
        <div
          className="relative mt-3 max-w-full overflow-x-auto pb-1"
          tabIndex={0}
          role="group"
          aria-label={t("crowd.fc.table", { date: longDay(selected.date) })}
        >
          <ol className="flex min-w-fit items-end gap-1" style={{ height: CHART_PX + 40 }}>
            {selected.cells.map((c) => {
              const h = (v: number) => Math.max(2, Math.round((v / max) * CHART_PX));
              return (
                <li
                  key={c.hour}
                  className="relative flex w-9 shrink-0 flex-col items-center"
                  data-hour={c.hour}
                  data-vigilance={c.vigilance}
                >
                  <span className="sr-only">{cellText(c)}</span>
                  <span aria-hidden="true" className="text-[0.7rem] font-medium tabular-nums">
                    {Math.round(c.p50)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="relative flex w-full justify-center"
                    style={{ height: CHART_PX }}
                  >
                    <span
                      className="absolute w-px bg-text-muted/70"
                      style={{ bottom: h(c.lo), height: Math.max(1, h(c.hi) - h(c.lo)) }}
                    />
                    <span
                      className={`absolute bottom-0 w-6 rounded-t-sm ${VIG_FILL[c.vigilance]} opacity-90`}
                      style={{ height: h(c.p50) }}
                    />
                  </span>
                  <span aria-hidden="true" className="mt-1 text-[0.7rem] text-text-muted tabular-nums">
                    {hourText(c.hour)}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-primary underline-offset-2 hover:underline">
            {t("crowd.fc.table", { date: longDay(selected.date) })}
          </summary>
          <div className="mt-2 max-w-full overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="py-1 pr-3 font-medium">
                    {t("crowd.fc.colHour")}
                  </th>
                  <th scope="col" className="py-1 pr-3 font-medium">
                    {t("crowd.fc.colWait")}
                  </th>
                  <th scope="col" className="py-1 pr-3 font-medium">
                    {t("crowd.fc.colRange")}
                  </th>
                  <th scope="col" className="py-1 font-medium">
                    {t("crowd.fc.colLevel")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {selected.cells.map((c) => (
                  <tr key={c.hour} className="border-b border-border/60">
                    <th scope="row" className="py-1 pr-3 font-normal tabular-nums">
                      {formatTime(`${c.hour}:00`)}
                    </th>
                    <td className="py-1 pr-3 tabular-nums">
                      {t("crowd.fc.minutes", { minutes: Math.round(c.p50) })}
                    </td>
                    <td className="py-1 pr-3 tabular-nums">
                      {Math.round(c.lo)}–{t("crowd.fc.minutes", { minutes: Math.round(c.hi) })}
                    </td>
                    <td className="py-1">
                      <VigilanceChip v={c.vigilance} short />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      <p className="mt-3 text-xs text-text-muted" data-testid="forecast-accuracy">
        {typeof model?.maeMinutes === "number" && typeof model.intervalCoverage === "number"
          ? t("crowd.fc.accuracy", {
              minutes: Math.max(1, Math.round(model.maeMinutes)),
              percent: Math.round(model.intervalCoverage * 100),
            })
          : t("crowd.fc.accuracyNone")}
      </p>
      <VigilanceLegend />
    </div>
  );
}
