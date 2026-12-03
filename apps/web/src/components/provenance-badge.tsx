"use client";

import type { DataClass, ProvenancedValue } from "@mds/contracts";
import type { MessageKey, Translator } from "@mds/i18n";
import { formatClock, minutesSince } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n-client";

const CLASS_STYLE: Record<DataClass, string> = {
  OBSERVED: "border-success/50 bg-success/10",
  ESTIMATED: "border-primary/40 bg-primary/10",
  HISTORICAL: "border-border bg-surface-muted",
  FORECAST: "border-border bg-surface-muted",
  SIMULATED: "border-warning/60 bg-warning/15",
};

export function classLabel(t: Translator, c: DataClass): string {
  return t(`crowd.class.${c}` as MessageKey);
}

export function ageText(t: Translator, iso: string, now: number): string {
  const m = minutesSince(iso, now);
  if (m < 1) return t("crowd.justNow");
  if (m < 120) return t("crowd.minutesAgo", { minutes: m });
  return t("crowd.hoursAgo", { hours: Math.floor(m / 60) });
}

/** True if the value is older than the temple's freshness threshold now (rechecked as time passes). */
export function isStaleNow(v: ProvenancedValue<unknown>, freshnessMinutes: number, now: number): boolean {
  return v.stale || minutesSince(v.asOf, now) > freshnessMinutes;
}

/**
 * The only way the website shows a crowd value's origin (ADR-017): its data class in words, its time and age,
 * confidence for estimates, and "Out of date" when stale. Crowd components take a ProvenancedValue, never a bare
 * number, so a value cannot be rendered without this badge.
 */
export function ProvenanceBadge({
  value,
  freshnessMinutes,
  now,
}: {
  value: ProvenancedValue<unknown>;
  freshnessMinutes: number;
  now: number;
}) {
  const t = useT();
  const locale = useLocale();
  const stale = isStaleNow(value, freshnessMinutes, now);
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span
        className={`rounded-full border px-2 py-0.5 font-medium ${CLASS_STYLE[value.dataClass]}`}
        data-data-class={value.dataClass}
      >
        {classLabel(t, value.dataClass)}
      </span>
      <span className="text-text-muted">
        {t("crowd.asOf", { time: formatClock(value.asOf, locale), ago: ageText(t, value.asOf, now) })}
        {value.dataClass === "ESTIMATED" && value.confidence !== undefined && (
          <> · {t("crowd.confidence", { percent: Math.round(value.confidence * 100) })}</>
        )}
      </span>
      {stale && (
        <span
          className="rounded-full border border-danger/50 bg-danger/10 px-2 py-0.5 font-medium"
          data-stale="true"
        >
          {t("crowd.stale")}
        </span>
      )}
    </span>
  );
}
