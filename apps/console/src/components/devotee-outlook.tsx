"use client";

import type { CrowdOutlook, OutlookLevel } from "@mds/contracts";
import { formatTime, type MessageKey } from "@mds/i18n";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";

/** Shape beside the level, so the level never rests on colour alone (same shapes as the website). */
const SHAPE: Record<OutlookLevel, string> = {
  LOW: "●",
  MODERATE: "▲",
  HIGH: "◆",
  VERY_HIGH: "■",
  UNKNOWN: "○",
};
const TONE: Record<OutlookLevel, string> = {
  LOW: "text-vig-green",
  MODERATE: "text-vig-yellow",
  HIGH: "text-vig-orange",
  VERY_HIGH: "text-vig-red",
  UNKNOWN: "text-text-muted",
};

function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 1 ? t("crowd.justNow") : t("crowd.minutesAgo", { minutes: m });
}

/**
 * The headline devotees see on the website and app (ADR-051): level, wait, where it came from and the
 * advice. Reloads whenever the console's own crowd reading changes (`version`), so staff can check that an
 * update has reached devotees.
 */
export function DevoteeOutlook({ templeId, version }: { templeId: string; version: string }) {
  const [o, setO] = useState<CrowdOutlook | null>(null);
  useEffect(() => {
    void api
      .GET("/v1/temples/{templeId}/crowd/outlook", { params: { path: { templeId } } })
      .then(({ data }) => data && setO(data));
  }, [templeId, version]);
  if (!o) return null;
  const n = o.now;
  const source =
    n.freshness === "STALE" && n.asOf
      ? t("outlook.stale", { ago: ago(n.asOf) })
      : [
          t(`outlook.source.${n.source}` as MessageKey),
          n.zone ? t("outlook.zone", { zone: n.zone }) : null,
          n.asOf && n.freshness === "FRESH" ? t("outlook.updated", { ago: ago(n.asOf) }) : null,
        ]
          .filter(Boolean)
          .join(" · ");
  const time = formatTime((o.advice === "GO_LATER" ? o.bestWindow?.from : o.opensAt) ?? "00:00");
  return (
    <div
      data-testid="devotee-outlook"
      data-level={n.level}
      data-source={n.source}
      className="flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-md border border-border p-3"
    >
      <span className="text-sm text-text-muted">{t("outlook.current")}</span>
      <span className={`font-semibold ${TONE[n.level]}`}>
        <span aria-hidden="true">{SHAPE[n.level]} </span>
        <span className="text-text">{t(`outlook.level.${n.level}` as MessageKey)}</span>
      </span>
      <span className="tabular-nums">
        {n.wait
          ? n.wait.min === n.wait.max
            ? t("crowd.waitExact", { min: n.wait.min })
            : t("outlook.waitRange", { min: n.wait.min, max: n.wait.max })
          : t("outlook.waitUnknown")}
      </span>
      <span className="text-sm text-text-muted">{source}</span>
      <span className="text-sm">{t(`outlook.advice.${o.advice}` as MessageKey, { time })}</span>
    </div>
  );
}
