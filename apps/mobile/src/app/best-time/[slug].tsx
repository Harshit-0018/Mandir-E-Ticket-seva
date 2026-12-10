import type { BestTimeToVisit } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  Heading,
  Hero,
  Loading,
  Notice,
  Screen,
  Small,
  Text,
} from "@/components/ui";
import { formatDate, formatTime, stateName } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { space, useColors } from "@/lib/theme";

/** "Best time to visit" (ADR-044): the same facts as the website page. */
export default function BestTimeScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const c = useColors();
  const [b, setB] = useState<BestTimeToVisit | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const { data } = await api.GET("/v1/catalog/temples/{slug}/best-time", {
        params: { path: { slug }, query: { locale } },
      });
      if (data) setB(data);
      else setError(true);
    } catch {
      setError(true);
    }
  }, [slug, locale]);
  useEffect(() => void load(), [load]);

  if (error)
    return (
      <Screen>
        <Notice tone="error">{t("common.networkError")}</Notice>
        <Button label={t("common.retry")} onPress={() => void load()} />
      </Screen>
    );
  if (!b) return <Loading label={t("common.loading")} />;

  const hour = (h: number) => formatTime(`${String(h).padStart(2, "0")}:00`);
  const wd = (n: number) => t(`weekday.${n}` as MessageKey);
  const days = (list: number[]) =>
    list.length === 7
      ? t("day.everyDay")
      : [...list]
          .sort()
          .map((d) => t(`day.${d}` as MessageKey))
          .join(", ");
  const name = b.temple.name;
  const sim = b.crowd?.dataClass === "SIMULATED";

  return (
    <Screen>
      <Stack.Screen options={{ title: t("bestTime.crumb") }} />
      <Hero
        title={t("bestTime.title", { name })}
        subtitle={`${b.temple.city}, ${stateName(b.temple.stateCode, locale)}`}
      >
        <Text style={{ color: c.onBrand, fontSize: 16, lineHeight: 23 }}>
          {b.crowd
            ? t("bestTime.introCrowd", {
                weeks: b.crowd.weeks,
                name,
                times: b.crowd.quietest
                  .slice(0, 3)
                  .map((x) => `${wd(x.weekday)} ${hour(x.hour)}`)
                  .join(", "),
                busy: b.crowd.busiest.map((x) => `${wd(x.weekday)} ${hour(x.hour)}`).join(", "),
              })
            : t("bestTime.introNone", { name })}
        </Text>
        {sim && <Text style={{ color: c.onBrand, fontWeight: "700" }}>{t("trip.simulated")}</Text>}
      </Hero>

      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Button
            label={t("trip.addToTrip")}
            onPress={() => router.push({ pathname: "/trip", params: { temples: slug } })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            kind="secondary"
            label={t("bestTime.askNarad")}
            onPress={() => router.push({ pathname: "/narad", params: { temple: slug, templeName: name } })}
          />
        </View>
      </View>

      <Card>
        <Heading level={2}>{t("bestTime.timingsTitle")}</Heading>
        {b.timings.length ? (
          b.timings.map((r, i) => (
            <View key={i}>
              <Body style={{ fontWeight: "600" }}>
                {formatTime(r.opens)} – {formatTime(r.closes)} · {r.label}
              </Body>
              <Small>{days(r.days)}</Small>
            </View>
          ))
        ) : (
          <Body>{t("bestTime.timingsNone", { name })}</Body>
        )}
        {b.timingsNote && <Small>{b.timingsNote}</Small>}
      </Card>

      {b.crowd && (
        <Card>
          <Heading level={2}>{t("bestTime.calmTitle")}</Heading>
          {(["quietest", "busiest"] as const).map((k) => (
            <View key={k} style={{ gap: 2 }}>
              <Body style={{ fontWeight: "700" }}>{t(`bestTime.${k}`)}</Body>
              {b.crowd![k].map((x) => (
                <Body key={`${x.weekday}-${x.hour}`}>
                  {wd(x.weekday)} {hour(x.hour)} — {t("bestTime.waitRange", { p50: x.p50, p90: x.p90 })}
                </Body>
              ))}
            </View>
          ))}
          <Small>
            {t("bestTime.calmBasis", { weeks: b.crowd.weeks })}
            {sim ? ` ${t("trip.simulated")}.` : ""}
          </Small>
        </Card>
      )}

      {b.nextDays.length > 0 && (
        <Card>
          <Heading level={2}>{t("bestTime.nextTitle")}</Heading>
          {b.nextDays.map((d) => (
            <Body key={d.date}>
              {formatDate(d.date, locale)}: {d.hours.map((h) => hour(h.hour)).join(", ")}
              {d.festival ? ` · ⚠ ${d.festival}` : ""}
            </Body>
          ))}
          <Small>{t("bestTime.nextNote")}</Small>
        </Card>
      )}

      <Card>
        <Heading level={2}>{t("bestTime.festTitle")}</Heading>
        {b.festivals.length ? (
          <>
            <Body>{t("bestTime.festIntro", { name })}</Body>
            {b.festivals.map((f) => (
              <View key={`${f.key}-${f.startsOn}`} style={{ gap: 2, marginTop: space.xs }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs, alignItems: "center" }}>
                  <Body style={{ fontWeight: "700" }}>{f.name}</Body>
                  {f.busy && <Badge label={t("bestTime.busy")} tone="danger" />}
                </View>
                <Small>
                  {f.startsOn === f.endsOn
                    ? formatDate(f.startsOn, locale)
                    : `${formatDate(f.startsOn, locale)} – ${formatDate(f.endsOn, locale)}`}
                </Small>
                {f.note && <Small>{f.note}</Small>}
              </View>
            ))}
          </>
        ) : (
          <Body>{t("bestTime.festNone", { name })}</Body>
        )}
      </Card>

      {b.visitingTips && (
        <Card>
          <Heading level={2}>{t("bestTime.tipsTitle")}</Heading>
          <Body>{b.visitingTips}</Body>
        </Card>
      )}
    </Screen>
  );
}
