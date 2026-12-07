"use client";

import type { CrowdPattern as Pattern, PatternCell } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n-client";
import { classLabel } from "./provenance-badge";

/** Light tints only, so the minutes inside every cell keep AA contrast in both themes. */
const SHADES = ["bg-primary/5", "bg-primary/10", "bg-primary/15", "bg-primary/20", "bg-primary/25"];
/** Monday first, the way most people read a week. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/**
 * Weekday × hour heatmap of usual waiting time. A real table: every cell states its minutes in text, the shading
 * only reinforces it. Labelled with its data class (past pattern, or simulated demo data).
 */
export function CrowdPattern({ slug, standalone = false }: { slug: string; standalone?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const [pattern, setPattern] = useState<Pattern["pattern"] | undefined>(undefined);
  useEffect(() => {
    const ctl = new AbortController();
    fetch(`${API_URL}/v1/catalog/temples/${slug}/crowd/pattern`, { signal: ctl.signal, cache: "no-cache" })
      .then((r) => (r.ok ? (r.json() as Promise<Pattern>) : { pattern: null }))
      .then((d) => setPattern(d.pattern))
      .catch(() => !ctl.signal.aborted && setPattern(null));
    return () => ctl.abort();
  }, [slug]);
  if (!pattern) return null;

  const cells = pattern.value.cells;
  const byKey = new Map<string, PatternCell>(cells.map((c) => [`${c.weekday}:${c.hour}`, c]));
  const hours = cells.map((c) => c.hour);
  const first = Math.min(...hours);
  const last = Math.max(...hours);
  const span = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const max = Math.max(1, ...cells.map((c) => c.p50));
  const shade = (p50: number) =>
    SHADES[Math.min(SHADES.length - 1, Math.floor((p50 / max) * SHADES.length))]!;

  const body = (
    <>
      <h3 id="pattern-heading" className="font-semibold">
        {t("pattern.title")}
      </h3>
      <p className="mt-1 text-sm text-text-muted">{t("pattern.subtitle", { weeks: pattern.value.weeks })}</p>
      <p className="mt-1 text-xs">
        <span
          className={`rounded-full border px-2 py-0.5 font-medium ${
            pattern.dataClass === "SIMULATED"
              ? "border-warning/60 bg-warning/15"
              : "border-border bg-surface-muted"
          }`}
          data-data-class={pattern.dataClass}
        >
          {classLabel(t, pattern.dataClass)}
        </span>{" "}
        <span className="text-text-muted">
          {t("pattern.basis", {
            class: classLabel(t, pattern.dataClass),
            samples: pattern.sampleSize ?? 0,
            date: formatDate(pattern.asOf, locale),
          })}
        </span>
      </p>
      {/* Keyboard users can scroll the wide table too (WCAG 2.1.1). */}
      <div
        className="relative mt-3 max-w-full overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-primary"
        tabIndex={0}
        role="group"
        aria-labelledby="pattern-heading"
      >
        <table className="border-separate border-spacing-0.5 text-xs" aria-labelledby="pattern-heading">
          <thead>
            <tr>
              <th scope="col" className="px-1 text-left font-medium">
                {t("pattern.day")}
              </th>
              {span.map((h) => (
                <th key={h} scope="col" className="px-1 font-normal text-text-muted">
                  {formatTime(`${h}:00`).replace(":00", "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {WEEK.map((d) => (
              <tr key={d}>
                <th scope="row" className="px-1 text-left font-medium">
                  {t(`weekday.${d}` as MessageKey)}
                </th>
                {span.map((h) => {
                  const c = byKey.get(`${d}:${h}`);
                  return c ? (
                    <td
                      key={h}
                      className={`min-w-9 rounded px-1 py-1 text-center tabular-nums ${shade(c.p50)}`}
                      title={t("pattern.cell", { p50: Math.round(c.p50), p90: Math.round(c.p90) })}
                    >
                      <span className="sr-only">
                        {t("pattern.cell", { p50: Math.round(c.p50), p90: Math.round(c.p90) })}
                      </span>
                      <span aria-hidden="true">{Math.round(c.p50)}</span>
                    </td>
                  ) : (
                    <td key={h} className="min-w-9 px-1 text-center text-text-muted">
                      <span className="sr-only">{t("pattern.noData")}</span>
                      <span aria-hidden="true">·</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-text-muted">{t("pattern.legend")}</p>
    </>
  );
  return standalone ? (
    <section
      aria-labelledby="pattern-heading"
      className="min-w-0 rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6"
    >
      {body}
    </section>
  ) : (
    <div className="mt-6 min-w-0 border-t border-border pt-5">{body}</div>
  );
}
