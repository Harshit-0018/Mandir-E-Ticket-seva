import type { CurrentCrowd, DataClass } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Badge, Body, Card, Heading, Small, type Tone } from "@/components/ui";
import { formatClock } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { space } from "@/lib/theme";

const CLASS_TONE: Record<DataClass, Tone> = {
  OBSERVED: "success",
  ESTIMATED: "info",
  HISTORICAL: "neutral",
  FORECAST: "info",
  SIMULATED: "warning",
};

/**
 * Crowd now (ADR-017): every value shows what kind of data it is, when it was true and, for estimates,
 * how confident we are. Nothing is shown when the temple has not reported recently: we never guess.
 */
export function CrowdCard({ slug }: { slug: string }) {
  const { t, locale } = useI18n();
  const [crowd, setCrowd] = useState<CurrentCrowd | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .GET("/v1/catalog/temples/{slug}/crowd", { params: { path: { slug } } })
        .then(({ data }) => live && (data ? setCrowd(data) : setError(true)))
        .catch(() => live && setError(true));
    void load();
    const timer = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [slug]);

  const zones = crowd?.zones.filter((z) => z.level || z.wait) ?? [];
  const ago = (iso: string) => {
    const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
    return m < 1
      ? t("crowd.justNow")
      : m < 60
        ? t("crowd.minutesAgo", { minutes: m })
        : t("crowd.hoursAgo", { hours: Math.floor(m / 60) });
  };

  return (
    <Card>
      <Heading level={2}>{t("crowd.title")}</Heading>
      <Small>{t("crowd.subtitle")}</Small>
      {error && <Body>{t("crowd.error")}</Body>}
      {crowd && zones.length === 0 && <Body>{t("crowd.none")}</Body>}
      {zones.map((z) => {
        const v = z.wait ?? z.level!;
        return (
          <View key={z.gateId ?? "all"} style={{ gap: space.xs, paddingTop: space.sm }}>
            <Heading level={3}>{z.name ?? t("crowd.wholeTemple")}</Heading>
            {z.level && (
              <Body>
                {t("crowd.level")}: {t(`crowd.level.${z.level.value}` as MessageKey)}
              </Body>
            )}
            {z.wait && (
              <Body>
                {t("crowd.wait")}:{" "}
                {z.wait.value.min === z.wait.value.max
                  ? t("crowd.waitExact", { min: z.wait.value.min })
                  : t("crowd.waitRange", { min: z.wait.value.min, max: z.wait.value.max })}
              </Body>
            )}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <Badge label={t(`crowd.class.${v.dataClass}` as MessageKey)} tone={CLASS_TONE[v.dataClass]} />
              {v.stale && <Badge label={t("crowd.stale")} tone="danger" />}
            </View>
            <Small>
              {t("crowd.asOf", { time: formatClock(v.asOf, locale), ago: ago(v.asOf) })}
              {v.confidence !== undefined
                ? ` · ${t("crowd.confidence", { percent: Math.round(v.confidence * 100) })}`
                : ""}
            </Small>
            {v.dataClass === "SIMULATED" && <Small>{t("crowd.simulatedHelp")}</Small>}
            {v.dataClass === "ESTIMATED" && <Small>{t("crowd.estimateHelp")}</Small>}
          </View>
        );
      })}
    </Card>
  );
}
