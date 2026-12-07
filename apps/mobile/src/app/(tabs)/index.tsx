import type { TempleSummary } from "@mds/contracts";
import { Link } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, View } from "react-native";
import {
  Badge,
  Body,
  Card,
  Field,
  Heading,
  Hero,
  Loading,
  Notice,
  Screen,
  Small,
  Text,
} from "@/components/ui";
import { commonsThumb, stateName } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { space, useColors } from "@/lib/theme";

export default function TemplesScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<TempleSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (query: string) => {
      setError(false);
      try {
        const { data } = await api.GET("/v1/catalog/temples", {
          params: { query: { q: query || undefined, locale, pageSize: 50 } },
        });
        if (data) setItems(data.items);
        else setError(true);
      } catch {
        setError(true);
      }
    },
    [locale],
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(q.trim()), q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [q, load]);

  return (
    <Screen
      testID="temples-screen"
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load(q.trim());
        setRefreshing(false);
      }}
    >
      <Hero title={t("web.heroTitle")} subtitle={t("search.subtitle")} />
      <Field
        label={t("web.searchLabel")}
        placeholder={t("web.searchPlaceholder")}
        value={q}
        onChangeText={setQ}
        returnKeyType="search"
        autoCorrect={false}
      />
      {error && <Notice tone="error">{t("web.apiUnavailable")}</Notice>}
      {!items && !error && <Loading label={t("bookings.loading")} />}
      {items && (
        <Small accessibilityLiveRegion="polite">
          {items.length === 1 ? t("search.resultsOne") : t("search.results", { count: items.length })}
        </Small>
      )}
      {items?.length === 0 && <Body>{t("search.noResults")}</Body>}
      {items?.map((temple) => (
        <Link key={temple.id} href={{ pathname: "/temples/[slug]", params: { slug: temple.slug } }} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={temple.name}>
            <Card style={{ padding: 0, overflow: "hidden" }}>
              {temple.image ? (
                <Image
                  source={{ uri: commonsThumb(temple.image.url, 500) }}
                  accessibilityIgnoresInvertColors
                  alt={temple.image.alt}
                  style={{ width: "100%", aspectRatio: 16 / 9, backgroundColor: c.surfaceMuted }}
                />
              ) : (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    width: "100%",
                    aspectRatio: 16 / 9,
                    backgroundColor: c.brand,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: c.accent, fontSize: 48 }}>ॐ</Text>
                </View>
              )}
              <View style={{ padding: space.lg, gap: space.xs }}>
                {temple.bookingMode === "DEMO" && <Badge label={t("search.demoBadge")} tone="warning" />}
                <Heading level={2}>{temple.name}</Heading>
                <Small>
                  {temple.city}, {stateName(temple.stateCode, locale)}
                </Small>
                <Body numberOfLines={2}>{temple.shortDescription}</Body>
              </View>
            </Card>
          </Pressable>
        </Link>
      ))}
    </Screen>
  );
}
