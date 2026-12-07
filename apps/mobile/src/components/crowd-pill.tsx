import type { CurrentCrowd } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { VigilanceChip } from "@/components/crowd-outlook";
import { Small } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { space } from "@/lib/theme";

/**
 * Crowd status on a temple card: warning colour in words, where it comes from and how old it is (ADR-017).
 * Shown only for a fresh whole-temple reading; nothing otherwise — we never guess.
 */
export function CrowdPill({ slug }: { slug: string }) {
  const { t } = useI18n();
  const [crowd, setCrowd] = useState<CurrentCrowd | null>(null);
  useEffect(() => {
    let live = true;
    api
      .GET("/v1/catalog/temples/{slug}/crowd", { params: { path: { slug } } })
      .then(({ data }) => live && data && setCrowd(data as CurrentCrowd))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);
  const zone = crowd?.zones.find((z) => z.gateId === null);
  const basis = zone?.wait ?? zone?.level;
  if (!zone?.vigilance || !basis || basis.stale) return null;
  const mins = Math.max(0, Math.floor((Date.now() - new Date(basis.asOf).getTime()) / 60_000));
  const age =
    mins < 1
      ? t("crowd.justNow")
      : mins < 120
        ? t("crowd.minutesAgo", { minutes: mins })
        : t("crowd.hoursAgo", { hours: Math.floor(mins / 60) });
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm }}>
      <VigilanceChip v={zone.vigilance} short />
      <Small>
        {t(`crowd.class.${basis.dataClass}` as MessageKey)} · {age}
      </Small>
    </View>
  );
}
