import type {
  CrowdForecast,
  DataClass,
  ForecastCell,
  PublicCrowdAlert,
  TempleStatusNow,
  Vigilance,
} from "@mds/contracts";
import type { Locale, MessageKey, Translator } from "@mds/i18n";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Badge, Body, Card, Heading, Small, Text, type Tone } from "@/components/ui";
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

/** The next three days of the forecast: quietest and busiest hour, a strip of hourly bars, festival days. */
export function ForecastCard({ slug }: { slug: string }) {
  const { t, locale } = useI18n();
  const c = useColors();
  const vig = useVig();
  const [data, setData] = useState<CrowdForecast | null>(null);

  useEffect(() => {
    let live = true;
    api
      .GET("/v1/catalog/temples/{slug}/crowd/forecast", { params: { path: { slug } } })
      .then(({ data: d }) => live && setData(d ?? null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);

  const f = data?.forecast;
  if (!f || f.value.cells.length === 0) return null;
  const byDay = new Map<string, ForecastCell[]>();
  for (const cell of f.value.cells) byDay.set(cell.date, [...(byDay.get(cell.date) ?? []), cell]);
  const days = [...byDay.entries()].slice(0, 3);
  const max = Math.max(1, ...f.value.cells.map((x) => x.hi));
  const model = data?.model;

  return (
    <Card>
      <Heading level={2}>{t("crowd.fc.title")}</Heading>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <Badge label={t(`crowd.class.${f.dataClass}` as MessageKey)} tone={CLASS_TONE[f.dataClass]} />
        {f.stale && <Badge label={t("crowd.stale")} tone="danger" />}
      </View>
      {f.dataClass === "SIMULATED" && <Small>{t("crowd.fc.simulatedHelp")}</Small>}
      {days.map(([date, cells], i) => {
        const quiet = [...cells].sort((a, b) => a.p50 - b.p50 || a.hour - b.hour)[0]!;
        const busy = [...cells].sort((a, b) => b.p50 - a.p50 || a.hour - b.hour)[0]!;
        const fest = cells.find((x) => x.festival)?.festival;
        return (
          <View key={date} style={{ gap: space.xs, paddingTop: space.sm }}>
            <Heading level={3}>
              {i === 0 ? t("crowd.fc.today") : i === 1 ? t("crowd.fc.tomorrow") : formatDate(date, locale)}
            </Heading>
            {fest && (
              <Small>
                ✦{" "}
                {fest.templeFestival
                  ? t("crowd.fc.templeFestival", { festival: fest.names[locale] ?? fest.names.en })
                  : t("crowd.fc.festival", { festival: fest.names[locale] ?? fest.names.en })}
              </Small>
            )}
            <Body>
              {t("crowd.fc.quietest", {
                time: formatTime(`${quiet.hour}:00`),
                minutes: Math.round(quiet.p50),
              })}
            </Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm }}>
              <Body>
                {t("crowd.fc.busiest", {
                  time: formatTime(`${busy.hour}:00`),
                  minutes: Math.round(busy.p50),
                })}
              </Body>
              <VigilanceChip v={busy.vigilance} short />
            </View>
            <View
              accessible
              accessibilityLabel={cells
                .map((x) =>
                  t("crowd.fc.hour", {
                    time: formatTime(`${x.hour}:00`),
                    p50: Math.round(x.p50),
                    lo: Math.round(x.lo),
                    hi: Math.round(x.hi),
                    label: vigLabel(t, x.vigilance),
                  }),
                )
                .join(". ")}
              style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 56 }}
            >
              {cells.map((x) => (
                <View
                  key={x.hour}
                  style={{
                    flex: 1,
                    height: Math.max(3, Math.round((x.p50 / max) * 56)),
                    backgroundColor: vig.fill[x.vigilance],
                    borderTopLeftRadius: 2,
                    borderTopRightRadius: 2,
                  }}
                />
              ))}
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>{formatTime(`${cells[0]!.hour}:00`)}</Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>
                {formatTime(`${cells[cells.length - 1]!.hour}:00`)}
              </Text>
            </View>
          </View>
        );
      })}
      <Small>
        {typeof model?.maeMinutes === "number" && typeof model.intervalCoverage === "number"
          ? t("crowd.fc.accuracy", {
              minutes: Math.max(1, Math.round(model.maeMinutes)),
              percent: Math.round(model.intervalCoverage * 100),
            })
          : t("crowd.fc.accuracyNone")}
      </Small>
    </Card>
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
