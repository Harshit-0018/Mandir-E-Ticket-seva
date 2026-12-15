import type { TempleSummary } from "@mds/contracts";
import { deityName } from "@mds/i18n";
import { Link, router } from "expo-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Image, Linking, Pressable, TextInput, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { CrowdPill } from "@/components/crowd-pill";
import { CalendarIcon, RouteIcon, SearchIcon, TempleIcon, VeenaIcon } from "@/components/icons";
import {
  Badge,
  Body,
  Card,
  Heading,
  Notice,
  Screen,
  SegmentTabs,
  Skeleton,
  Small,
  Text,
} from "@/components/ui";
import { firstName, stateName } from "@/lib/format";
import { HERO_PHOTO } from "@/lib/hero-photo";
import { commonsSource } from "@/lib/images";
import { useI18n } from "@/lib/i18n";
import { api, useSession } from "@/lib/session";
import { cardShadow, radius, space, useColors, withFont } from "@/lib/theme";

const HERO_HEIGHT = 290;

/** The Kashi photograph with the greeting written over it, darkened towards the bottom so text reads. */
function HomeHero({ greeting }: { greeting: string | null }) {
  const { t } = useI18n();
  return (
    <View
      style={{
        height: HERO_HEIGHT,
        borderRadius: radius.lg + 4,
        overflow: "hidden",
        backgroundColor: "#3A2A22",
        marginHorizontal: -space.sm,
      }}
    >
      <Image
        source={commonsSource(HERO_PHOTO.src, 960)}
        accessibilityIgnoresInvertColors
        alt={t("web.heroPhotoAlt")}
        style={{ position: "absolute", width: "100%", height: "100%" }}
        resizeMode="cover"
      />
      <Svg style={{ position: "absolute", width: "100%", height: "100%" }} pointerEvents="none">
        <Defs>
          <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#1C120D" stopOpacity="0.15" />
            <Stop offset="0.45" stopColor="#1C120D" stopOpacity="0.2" />
            <Stop offset="1" stopColor="#1C120D" stopOpacity="0.85" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#shade)" />
      </Svg>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t("web.photoCredit", { author: HERO_PHOTO.author, licence: HERO_PHOTO.licence })}
        onPress={() => void Linking.openURL(HERO_PHOTO.sourcePageUrl)}
        hitSlop={8}
        style={{
          position: "absolute",
          top: space.md,
          right: space.md,
          backgroundColor: "rgba(28,18,13,0.55)",
          borderRadius: 999,
          paddingHorizontal: space.sm,
          paddingVertical: 3,
        }}
      >
        <Text style={{ color: "#FFFFFF", fontSize: 10 }}>
          {t("app.photoShort", { author: HERO_PHOTO.author, licence: HERO_PHOTO.licence })}
        </Text>
      </Pressable>
      <View
        style={{
          position: "absolute",
          left: space.xl,
          right: space.xl,
          bottom: space.xxl + space.md,
          gap: 6,
        }}
      >
        <Text style={{ color: "#F8E3CA", fontSize: 14, fontWeight: "600" }}>{greeting ?? t("app.name")}</Text>
        <Text
          accessibilityRole="header"
          style={withFont({ color: "#FFFFFF", fontSize: 32, lineHeight: 38, fontWeight: "700" }, "display")}
        >
          {t("app.homeTitle")}
        </Text>
        <Text style={{ color: "rgba(255,255,255,0.88)", fontSize: 15, lineHeight: 21 }}>
          {t("app.homeSubtitle")}
        </Text>
      </View>
    </View>
  );
}

/** Search box that sits over the bottom edge of the photograph. */
function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const c = useColors();
  const { t } = useI18n();
  return (
    <View
      style={[
        {
          marginTop: -(space.xxl + space.lg),
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
          minHeight: 56,
          paddingHorizontal: space.lg,
          backgroundColor: c.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: c.border,
        },
        cardShadow,
      ]}
    >
      <SearchIcon color={c.textMuted} />
      <TextInput
        accessibilityLabel={t("web.searchLabel")}
        placeholder={t("web.searchPlaceholder")}
        placeholderTextColor={c.textMuted}
        value={value}
        onChangeText={onChange}
        returnKeyType="search"
        autoCorrect={false}
        style={withFont({ flex: 1, color: c.text, fontSize: 17, minHeight: 54 })}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("app.clearSearch")}
          onPress={() => onChange("")}
          hitSlop={10}
        >
          <Text style={{ color: c.textMuted, fontSize: 18 }}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One of the three shortcuts under the search box. */
function QuickTile({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flex: 1,
          alignItems: "center",
          gap: space.sm,
          paddingVertical: space.md,
          paddingHorizontal: space.xs,
          backgroundColor: pressed ? c.surfaceMuted : c.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: c.border,
        },
      ]}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: c.accentSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {icon}
      </View>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: "600", textAlign: "center" }} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function TemplesScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const { session } = useSession();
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

  const name = session.status === "signed-in" ? firstName(session.name) : "";

  return (
    <Screen
      testID="temples-screen"
      topInset
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load(q.trim());
        setRefreshing(false);
      }}
    >
      <HomeHero greeting={name ? t("account.greeting", { name }) : null} />
      <SearchBox value={q} onChange={setQ} />

      {deities.length > 0 && (
        <SegmentTabs
          label={t("search.byDeity")}
          items={[
            { key: "", label: t("search.allDeities") },
            ...deities.map((d) => ({ key: d, label: deityName(d, locale) })),
          ]}
          value={deity}
          onChange={setDeity}
        />
      )}

      {!q && !deity && (
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <QuickTile
            icon={<RouteIcon color={c.primary} />}
            label={t("app.quickTrip")}
            onPress={() => router.push("/trip")}
          />
          <QuickTile
            icon={<VeenaIcon color={c.primary} />}
            label={t("narad.fab")}
            onPress={() => router.navigate("/narad")}
          />
          <QuickTile
            icon={<CalendarIcon color={c.primary} />}
            label={t("web.navFestivals")}
            onPress={() => router.navigate("/festivals")}
          />
        </View>
      )}

      {error && <Notice tone="error">{t("web.apiUnavailable")}</Notice>}
      {!items && !error && <Skeleton label={t("bookings.loading")} />}
      {items && (
        <Heading level={2} accessibilityLiveRegion="polite">
          {items.length === 1 ? t("search.resultsOne") : t("search.results", { count: items.length })}
        </Heading>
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
