import type { DataClass, PublicCrowdAlert, TempleStatusNow, Vigilance } from "@mds/contracts";
import type { Locale, MessageKey, Translator } from "@mds/i18n";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Badge, Body, Heading, Small, Text, type Tone } from "@/components/ui";
import { formatClock, formatDate, formatDateTime, formatTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { radius, space, useColors } from "@/lib/theme";

/**
 * R3 (ADR-042) on the phone: crowd warnings on the Green / Yellow / Orange / Red scale, and a short forecast
 * for the next three days. Colour always comes with words; demo data is always labelled.
 */

const SHAPE: Record<Vigilance, string> = { GREEN: "●", YELLOW: "▲", ORANGE: "◆", RED: "■" };
const CLASS_TONE: Record<DataClass, Tone> = {
  OBSERVED: "success",
  ESTIMATED: "info",
  HISTORICAL: "neutral",
  FORECAST: "info",
  SIMULATED: "warning",
};

function vigLabel(t: Translator, v: Vigilance): string {
  return t("crowd.vigLabel", {
    colour: t(`crowd.vig.${v}` as MessageKey),
    meaning: t(`crowd.vigMeaning.${v}` as MessageKey),
  });
}

function useVig() {
  const c = useColors();
  return {
    fill: { GREEN: c.vigGreen, YELLOW: c.vigYellow, ORANGE: c.vigOrange, RED: c.vigRed } as Record<
      Vigilance,
      string
    >,
    on: { GREEN: c.onVigGreen, YELLOW: c.onVigYellow, ORANGE: c.onVigOrange, RED: c.onVigRed } as Record<
      Vigilance,
      string
    >,
  };
}

export function VigilanceChip({ v, short = false }: { v: Vigilance; short?: boolean }) {
  const { t } = useI18n();
  const vig = useVig();
  const label = vigLabel(t, v);
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        gap: space.xs,
        backgroundColor: vig.fill[v],
        borderRadius: 999,
        paddingHorizontal: space.sm,
        paddingVertical: 2,
      }}
    >
      <Text style={{ color: vig.on[v], fontSize: 13, fontWeight: "700" }}>
        {SHAPE[v]} {short ? t(`crowd.vig.${v}` as MessageKey) : label}
      </Text>
    </View>
  );
}

function alertTitle(t: Translator, a: PublicCrowdAlert, locale: Locale): string {
  const zone = a.gate?.name ?? t("crowd.alert.wholeTemple");
  switch (a.kind) {
    case "CROWD_RISING":
      return t("crowd.alert.rising", { zone });
    case "CROWD_EASING":
      return t("crowd.alert.easing", { zone });
    case "FESTIVAL_PEAK":
      return t("crowd.alert.festival", {
        festival: a.params.festival?.names[locale] ?? "",
        date: formatDate(a.params.date ?? a.startsAt, locale),
      });
    case "FORECAST_PEAK":
      return t("crowd.alert.forecast", {
        date: formatDate(a.params.date ?? a.startsAt, locale),
        from: formatTime(`${a.params.fromHour ?? 0}:00`),
        to: formatTime(`${((a.params.toHour ?? 0) + 1) % 24}:00`),
      });
  }
}

function alertBody(t: Translator, a: PublicCrowdAlert): string {
  switch (a.kind) {
    case "CROWD_RISING":
      return a.params.waitMin !== undefined && a.params.waitMax !== undefined
        ? t("crowd.alert.risingWait", { min: a.params.waitMin, max: a.params.waitMax })
        : t("crowd.alert.risingNoWait");
    case "CROWD_EASING":
      return t("crowd.alert.easingBody");
    case "FESTIVAL_PEAK":
      return a.params.festival?.templeFestival ? t("crowd.alert.festivalOwn") : t("crowd.alert.festivalBusy");
    case "FORECAST_PEAK":
      return t("crowd.alert.forecastBody", { minutes: a.params.waitMax ?? 0 });
  }
}

/** Crowd warnings in effect, refreshed every minute. Nothing is shown when there are none. */
export function CrowdAlerts({ slug }: { slug: string }) {
  const { t, locale } = useI18n();
  const c = useColors();
  const vig = useVig();
  const [alerts, setAlerts] = useState<PublicCrowdAlert[]>([]);

  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .GET("/v1/catalog/temples/{slug}/status", { params: { path: { slug } } })
        .then(({ data }) => live && data && setAlerts((data as TempleStatusNow).alerts ?? []))
        .catch(() => undefined);
    void load();
    const timer = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [slug]);

  if (alerts.length === 0) return null;
  return (
    <View accessibilityRole="summary" accessibilityLabel={t("crowd.alerts")} style={{ gap: space.sm }}>
      {alerts.map((a) => (
        <View
          key={a.id}
          accessibilityLiveRegion="polite"
          style={{
            borderWidth: 1,
            borderColor: c.border,
            borderLeftWidth: 6,
            borderLeftColor: vig.fill[a.vigilance],
            borderRadius: radius.md,
            backgroundColor: c.surface,
            padding: space.md,
            gap: space.xs,
          }}
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <VigilanceChip v={a.vigilance} />
            <Badge label={t(`crowd.class.${a.dataClass}` as MessageKey)} tone={CLASS_TONE[a.dataClass]} />
          </View>
          <Heading level={3}>{alertTitle(t, a, locale)}</Heading>
          <Body>{alertBody(t, a)}</Body>
          <Small>
            {a.kind === "CROWD_RISING"
              ? t("crowd.alert.since", { time: formatClock(a.startsAt, locale) })
              : a.endsAt
                ? t("crowd.alert.until", { time: formatDateTime(a.endsAt, locale) })
                : ""}
          </Small>
        </View>
      ))}
    </View>
  );
}

/** Emergency notice from the temple (ADR-049), refreshed every 30 seconds; nothing when there is none. */
export function EmergencyBanner({ slug }: { slug: string }) {
  const { t, locale } = useI18n();
  const c = useColors();
  const [emergency, setEmergency] = useState<TempleStatusNow["emergency"]>(null);

  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .GET("/v1/catalog/temples/{slug}/status", { params: { path: { slug } } })
        .then(({ data }) => live && data && setEmergency((data as TempleStatusNow).emergency ?? null))
        .catch(() => undefined);
    void load();
    const timer = setInterval(load, 30_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [slug]);

  if (!emergency) return null;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={{
        borderWidth: 2,
        borderColor: c.danger,
        borderRadius: radius.md,
        backgroundColor: c.surface,
        padding: space.md,
        gap: space.xs,
      }}
    >
      <Text style={{ color: c.danger, fontWeight: "800", fontSize: 17 }}>
        ⚠️ {t("temple.emergency.title")}
      </Text>
      <Body>{emergency.message}</Body>
      <Small>{t("temple.emergency.since", { time: formatDateTime(emergency.startedAt, locale) })}</Small>
    </View>
  );
}
