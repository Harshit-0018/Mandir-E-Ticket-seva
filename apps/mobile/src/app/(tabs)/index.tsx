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
  Loading,
  Notice,
  Screen,
  SegmentTabs,
  Small,
  Text,
} from "@/components/ui";
import { CrowdPill } from "@/components/crowd-pill";
import { TempleIcon } from "@/components/icons";
import { stateName } from "@/lib/format";
import { commonsSource } from "@/lib/images";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { HERO_PHOTO } from "@/lib/hero-photo";
import { radius, space, useColors } from "@/lib/theme";

export default function TemplesScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<TempleSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deity, setDeity] = useState("");
  const [deities, setDeities] = useState<string[]>([]);

  useEffect(() => {
    api
      .GET("/v1/catalog/facets")
      .then(({ data }) => data && setDeities(data.deities.slice(0, 10).map((d) => d.name)))
      .catch(() => undefined);
  }, []);

  const load = useCallback(
    async (query: string) => {
      setError(false);
      try {
        const { data } = await api.GET("/v1/catalog/temples", {
          params: { query: { q: query || undefined, deity: deity || undefined, locale, pageSize: 50 } },
        });
        if (data) setItems(data.items);
        else setError(true);
      } catch {
        setError(true);
      }
    },
    [locale, deity],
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
      <View style={{ gap: space.md }}>
        <View style={{ borderRadius: radius.lg, overflow: "hidden", backgroundColor: c.surfaceMuted }}>
          <Image
            source={commonsSource(HERO_PHOTO.src, 960)}
            accessibilityIgnoresInvertColors
            alt={t("web.heroPhotoAlt")}
            style={{ width: "100%", aspectRatio: 16 / 10 }}
          />
        </View>
        <Small>
          {t("web.heroPhotoCaption")} ·{" "}
          {t("web.photoCredit", { author: HERO_PHOTO.author, licence: HERO_PHOTO.licence })}
        </Small>
        <Text
          style={{
            color: c.textMuted,
            fontSize: 12,
            fontWeight: "600",
            letterSpacing: locale === "en" ? 1.2 : 0,
          }}
        >
          {locale === "en" ? t("web.heroEyebrow").toUpperCase() : t("web.heroEyebrow")}
        </Text>
        <Heading style={{ fontSize: 30, lineHeight: 36, fontWeight: "500" }}>{t("web.heroTitle")}</Heading>
        <Body muted>{t("web.heroSubtitle")}</Body>
      </View>
      <Link href="/trip" asChild>
        <Pressable accessibilityRole="link">
          <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Heading level={2}>{t("trip.homeTitle")}</Heading>
              <Body muted>{t("trip.homeText")}</Body>
            </View>
            <Text style={{ color: c.primary, fontSize: 22 }} accessibilityElementsHidden>
              →
            </Text>
          </Card>
        </Pressable>
      </Link>
      <Field
        label={t("web.searchLabel")}
        placeholder={t("web.searchPlaceholder")}
        value={q}
        onChangeText={setQ}
        returnKeyType="search"
        autoCorrect={false}
      />
      {deities.length > 0 && (
        <SegmentTabs
          label={t("search.byDeity")}
          items={[{ key: "", label: t("search.allDeities") }, ...deities.map((d) => ({ key: d, label: d }))]}
          value={deity}
          onChange={setDeity}
        />
      )}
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
                  source={commonsSource(temple.image.url, 500)}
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
                    backgroundColor: c.surfaceMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <TempleIcon color={c.primary} size={40} />
                </View>
              )}
              <View style={{ padding: space.lg, gap: space.xs }}>
                {temple.bookingMode === "DEMO" && <Badge label={t("search.demoBadge")} tone="warning" />}
                <Heading level={2}>{temple.name}</Heading>
                <Small>
                  {temple.city}, {stateName(temple.stateCode, locale)}
                </Small>
                <Body numberOfLines={2}>{temple.shortDescription}</Body>
                <CrowdPill slug={temple.slug} />
              </View>
            </Card>
          </Pressable>
        </Link>
      ))}
    </Screen>
  );
}
