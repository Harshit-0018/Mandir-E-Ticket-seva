import type { Festival } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Badge, Body, Card, Heading, Loading, Notice, Screen, Small, Text } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { radius, space, TOUCH, useColors } from "@/lib/theme";

const YEARS = [2026, 2027, 2028] as const;
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const days = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Festival calendar 2026–2028 (same data and labels as the website). */
export default function FestivalsScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const today = istToday();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState<number>(
    (YEARS as readonly number[]).includes(thisYear) ? thisYear : YEARS[0],
  );
  const [items, setItems] = useState<Festival[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    setItems(null);
    try {
      const { data } = await api.GET("/v1/catalog/festivals", {
        params: { query: { from: `${year}-01-01`, to: `${year}-12-31`, locale, limit: 200 } },
      });
      if (data) setItems(data.items);
      else setError(true);
    } catch {
      setError(true);
    }
  }, [year, locale]);
  useEffect(() => void load(), [load]);

  const when = (f: Festival) => {
    const start = days(today, f.startsOn);
    if (days(today, f.endsOn) < 0) return { text: t("festivals.past"), past: true };
    if (start <= 0 && f.startsOn !== f.endsOn) return { text: t("festivals.ongoing"), past: false };
    if (start === 0) return { text: t("festivals.today"), past: false };
    if (start === 1) return { text: t("festivals.tomorrow"), past: false };
    return { text: t("festivals.inDays", { days: start }), past: false };
  };

  return (
    <Screen testID="festivals-screen" onRefresh={() => void load()}>
      <Heading>{t("festivals.title")}</Heading>
      <Body muted>{t("festivals.subtitle")}</Body>
      <View
        style={{ flexDirection: "row", gap: space.sm }}
        accessibilityRole="tablist"
        accessibilityLabel={t("festivals.yearTabs")}
      >
        {YEARS.map((y) => (
          <Pressable
            key={y}
            accessibilityRole="tab"
            accessibilityState={{ selected: y === year }}
            onPress={() => setYear(y)}
            style={{
              flex: 1,
              minHeight: TOUCH,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: y === year ? c.primary : c.border,
              backgroundColor: y === year ? c.primary : c.surface,
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: "700", color: y === year ? c.onPrimary : c.text }}>
              {y}
            </Text>
          </Pressable>
        ))}
      </View>
      <Small>{t("festivals.calcNote")}</Small>
      {error && <Notice tone="error">{t("festivals.unavailable")}</Notice>}
      {!items && !error && <Loading label={t("common.loading")} />}
      {items?.length === 0 && <Body muted>{t("festivals.empty")}</Body>}
      {items?.map((f) => {
        const w = when(f);
        return (
          <Card key={f.id} style={{ opacity: w.past ? 0.7 : 1 }}>
            <Heading level={2}>{f.name}</Heading>
            {f.altName && <Small>{f.altName}</Small>}
            <Body style={{ fontWeight: "600" }}>
              {f.startsOn === f.endsOn
                ? formatDate(f.startsOn, locale)
                : t("festivals.range", {
                    from: formatDate(f.startsOn, locale),
                    to: formatDate(f.endsOn, locale),
                  })}
            </Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              <Badge label={w.text} tone={w.past ? "neutral" : "info"} />
              {f.busy && !w.past && <Badge label={t("festivals.busy")} tone="warning" />}
              <Badge
                label={t(`festivals.basis.${f.dateBasis}` as MessageKey)}
                tone={f.dateBasis === "EXPECTED" ? "warning" : "neutral"}
              />
            </View>
            <Body muted>{f.description}</Body>
            {f.temples.map((tl) => (
              <Pressable
                key={tl.slug}
                accessibilityRole="link"
                onPress={() => router.push({ pathname: "/temples/[slug]", params: { slug: tl.slug } })}
                style={{ minHeight: TOUCH, justifyContent: "center" }}
              >
                <Text style={{ color: c.primary, fontWeight: "600", fontSize: 16 }}>{tl.name}</Text>
                <Small>{tl.note}</Small>
              </Pressable>
            ))}
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(f.source.url)}>
              <Small>
                {t("festivals.source", { title: f.source.title })} ·{" "}
                {t("festivals.checked", { date: formatDate(f.verifiedAt, locale) })}
              </Small>
            </Pressable>
          </Card>
        );
      })}
    </Screen>
  );
}
