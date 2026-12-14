import type { CrowdOutlook } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { LEVEL_SHAPE, useLevelColour } from "@/components/crowd-forecast";
import { Small, Text } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { space } from "@/lib/theme";

/**
 * Crowd line on a temple card (ADR-051): the level in words, then its source. A fresh report shows its age;
 * an expectation says "Expected now"; nothing appears when nothing is known.
 */
export function CrowdPill({ slug }: { slug: string }) {
  const { t } = useI18n();
  const colour = useLevelColour();
  const [o, setO] = useState<CrowdOutlook | null>(null);
  useEffect(() => {
    let live = true;
    api
      .GET("/v1/catalog/temples/{slug}/crowd/outlook", { params: { path: { slug } } })
      .then(({ data }) => live && data && setO(data as CrowdOutlook))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);
  const n = o?.now;
  if (!n || n.level === "UNKNOWN" || n.freshness === "STALE") return null;
  let detail = t(n.source === "SIMULATED" ? "outlook.source.SIMULATED" : "outlook.expectedNow");
  if (n.freshness === "FRESH" && n.asOf) {
    const m = Math.max(0, Math.floor((Date.now() - new Date(n.asOf).getTime()) / 60_000));
    const age =
      m < 1
        ? t("crowd.justNow")
        : m < 120
          ? t("crowd.minutesAgo", { minutes: m })
          : t("crowd.hoursAgo", { hours: Math.floor(m / 60) });
    detail = `${t(`outlook.source.${n.source}` as MessageKey)} · ${age}`;
  }
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm }}>
      <Text style={{ color: colour(n.level), fontSize: 16 }}>{LEVEL_SHAPE[n.level]}</Text>
      <Text style={{ fontWeight: "600" }}>{t(`outlook.level.${n.level}` as MessageKey)}</Text>
      <Small>{detail}</Small>
    </View>
  );
}
