import type { MessageKey } from "@mds/i18n";
import { LevelDot } from "@/components/crowd-outlook";
import { getCrowdOutlook } from "@/lib/catalog";
import { minutesSince } from "@/lib/format";
import { getI18n } from "@/lib/i18n";

/**
 * Compact crowd line on a temple card (ADR-051): the level in words with its dot, then where it comes from.
 * A fresh report shows its age; an expectation says "Expected now"; nothing is shown when nothing is known.
 */
export async function CrowdPill({ slug }: { slug: string }) {
  const [o, { t }] = await Promise.all([getCrowdOutlook(slug), getI18n()]);
  const n = o?.now;
  if (!n || n.level === "UNKNOWN" || n.freshness === "STALE") return null;
  const label = t(`outlook.level.${n.level}` as MessageKey);
  let detail: string;
  if (n.freshness === "FRESH" && n.asOf) {
    const mins = minutesSince(n.asOf, Date.now());
    const age =
      mins < 1
        ? t("crowd.justNow")
        : mins < 120
          ? t("crowd.minutesAgo", { minutes: mins })
          : t("crowd.hoursAgo", { hours: Math.floor(mins / 60) });
    detail = `${t(`outlook.source.${n.source}` as MessageKey)} · ${age}`;
  } else {
    detail = t(n.source === "SIMULATED" ? "outlook.source.SIMULATED" : "outlook.expectedNow");
  }
  return (
    <span
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
      data-level={n.level}
      data-source={n.source}
    >
      <LevelDot level={n.level} />
      <span className="font-medium">{label}</span>
      <span className="text-xs text-text-muted">{detail}</span>
    </span>
  );
}
