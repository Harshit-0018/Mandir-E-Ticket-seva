"use client";

import type { ZoneCrowd } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { useT } from "@/lib/i18n-client";
import { CrowdForecast } from "./crowd-forecast";
import { CrowdPattern } from "./crowd-pattern";
import { isStaleNow, ProvenanceBadge } from "./provenance-badge";
import { useTempleLive } from "./temple-live";
import { VIG_EDGE, VigilanceChip } from "./vigilance";

/** Text carries the level; the shape only reinforces it (WCAG 1.4.1). */
const LEVEL_MARK = { LOW: "▁", MODERATE: "▃", HIGH: "▅", VERY_HIGH: "▇" } as const;

/**
 * "Crowd right now": the temple's latest snapshot per zone, each value with its provenance badge, plus the usual
 * pattern. Shows an honest empty state for temples that take bookings here; otherwise nothing when there is no data.
 */
export function CrowdPanel({ slug, bookable }: { slug: string; bookable: boolean }) {
  const t = useT();
  const live = useTempleLive();
  if (!live) return null;
  const { crowd, mode, now } = live;
  const zones = crowd.status === "ready" ? crowd.data.zones : [];
  if (!bookable && crowd.status !== "loading" && zones.length === 0) {
    return (
      <>
        <CrowdForecast slug={slug} standalone />
        <CrowdPattern slug={slug} standalone />
      </>
    );
  }
  const simulated = zones.some(
    (z) => z.level?.dataClass === "SIMULATED" || z.wait?.dataClass === "SIMULATED",
  );
  const estimated = zones.some(
    (z) => z.wait?.dataClass === "ESTIMATED" || z.level?.dataClass === "ESTIMATED",
  );

  return (
    <section
      aria-labelledby="crowd-heading"
      className="min-w-0 rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="crowd-heading" className="text-xl font-semibold">
          {t("crowd.title")}
        </h2>
        <span className="text-xs text-text-muted">
          {mode === "live" ? t("crowd.live") : t("crowd.polling")}
        </span>
      </div>
      <p className="mt-1 text-sm text-text-muted">{t("crowd.subtitle")}</p>
      {simulated && <p className="mt-2 rounded-md bg-warning/10 p-3 text-sm">{t("crowd.simulatedHelp")}</p>}

      <div aria-live="polite" className="mt-4">
        {crowd.status === "loading" && <p className="text-sm text-text-muted">{t("crowd.loading")}</p>}
        {crowd.status === "error" && <p role="alert">{t("crowd.error")}</p>}
        {crowd.status === "ready" && zones.length === 0 && (
          <p className="text-text-muted">{t("crowd.none")}</p>
        )}
        {crowd.status === "ready" && zones.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {zones.map((z) => (
              <Zone key={z.gateId ?? "temple"} zone={z} freshness={crowd.data.freshnessMinutes} now={now} />
            ))}
          </ul>
        )}
        {estimated && !simulated && <p className="mt-3 text-xs text-text-muted">{t("crowd.estimateHelp")}</p>}
      </div>
      <CrowdForecast slug={slug} />
      <CrowdPattern slug={slug} />
    </section>
  );
}

function Zone({ zone, freshness, now }: { zone: ZoneCrowd; freshness: number; now: number }) {
  const t = useT();
  const anyStale = [zone.level, zone.wait].some((v) => v && isStaleNow(v, freshness, now));
  // A warning colour only for fresh figures; an old reading shows no colour at all.
  const vig = anyStale ? null : zone.vigilance;
  return (
    <li
      className={`flex min-w-0 flex-col gap-3 rounded-md border border-border p-4 ${
        vig ? `border-l-[6px] ${VIG_EDGE[vig]}` : ""
      } ${anyStale ? "border-dashed bg-surface-muted" : ""}`}
      data-zone={zone.gateId ?? "temple"}
      data-vigilance={vig ?? undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{zone.name ?? t("crowd.wholeTemple")}</h3>
        {vig && <VigilanceChip v={vig} short />}
      </div>
      {zone.level && (
        <div className="flex flex-col gap-1">
          <p>
            <span className="text-sm text-text-muted">{t("crowd.level")}: </span>
            <span className="font-semibold">
              <span aria-hidden="true">{LEVEL_MARK[zone.level.value]} </span>
              {t(`crowd.level.${zone.level.value}` as MessageKey)}
            </span>
          </p>
          <ProvenanceBadge value={zone.level} freshnessMinutes={freshness} now={now} />
        </div>
      )}
      {zone.wait && (
        <div className="flex flex-col gap-1">
          <p>
            <span className="text-sm text-text-muted">{t("crowd.wait")}: </span>
            <span className="font-semibold tabular-nums">
              {zone.wait.value.min === zone.wait.value.max
                ? t("crowd.waitExact", { min: zone.wait.value.min })
                : t("crowd.waitRange", { min: zone.wait.value.min, max: zone.wait.value.max })}
            </span>
          </p>
          <ProvenanceBadge value={zone.wait} freshnessMinutes={freshness} now={now} />
        </div>
      )}
    </li>
  );
}
