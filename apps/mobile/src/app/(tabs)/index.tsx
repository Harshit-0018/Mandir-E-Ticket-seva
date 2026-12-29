import { OfflineTemples, saveLibrary } from "@/components/offline";
import { cataloguePages } from "@/lib/catalogue";
import { SaveTemple, useDiscovery, useFestivals, FestivalLine } from "@/components/discovery";
import { discover } from "@/lib/discovery";
import { TRIP_MAX_TEMPLES, type TempleSummary } from "@mds/contracts";
import { deityName } from "@mds/i18n";
import { Link, router } from "expo-router";
import { type ReactNode, useCallback, useEffect, useMemo, useState, useRef } from "react";
import { AppState, Image, Pressable, TextInput, View } from "react-native";
import { HomeHeader, NextVisit } from "@/components/home-header";
import { HOME_BATCH } from "@/lib/home";
import { CrowdPill } from "@/components/crowd-pill";
import { PersonIcon, CalendarIcon, RouteIcon, SearchIcon, TempleIcon, VeenaIcon } from "@/components/icons";
import {
  Badge,
  Body,
  Button,
  Heading,
  Notice,
  Screen,
  SegmentTabs,
  Skeleton,
  Small,
  Text,
} from "@/components/ui";
import { stateName } from "@/lib/format";
import { commonsSource } from "@/lib/images";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { cardShadow, radius, space, useColors, withFont } from "@/lib/theme";

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const c = useColors();
  const { t } = useI18n();
  return (
    <View
      style={[
        {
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
        style={withFont({ flex: 1, minWidth: 0, color: c.text, fontSize: 16, minHeight: 54 })}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("app.clearSearch")}
          onPress={() => onChange("")}
          style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" }}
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
          paddingVertical: space.xs,
          paddingHorizontal: space.xs,
          backgroundColor: pressed ? c.surfaceMuted : "transparent",
          borderRadius: radius.lg,
        },
      ]}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: c.accentSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {icon}
      </View>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: "600", textAlign: "center" }}>{label}</Text>
    </Pressable>
  );
}

export default function TemplesScreen() {
  const { t, locale } = useI18n();
  const c = useColors();
  const [visible, setVisible] = useState(HOME_BATCH);
  const [revision, setRevision] = useState(0);
  const retries = useRef(0);
  const request = useRef(0);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"all" | "saved" | "ideas">("all");
  const { recent, setRecent, ready, saved, error: storageError, restore } = useDiscovery();
  const events = useFestivals(mode !== "all");
  const [page, setPage] = useState<{
    items: TempleSummary[];
    locale: typeof locale;
    complete: boolean;
    at: number;
  } | null>(null);
  const catalogue = page?.items ?? null;
  const [cacheError, setCacheError] = useState(false);
  useEffect(() => {
    if (!ready || !page) return;
    let active = true;
    void saveLibrary(page.locale, page.items, saved, page.complete, page.at)
      .then(() => {
        if (active) setCacheError(false);
      })
      .catch(() => {
        if (active) setCacheError(true);
      });
    return () => {
      active = false;
    };
  }, [ready, page, saved]);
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

  const { favourites, ideas, dates } = useMemo(
    () => discover(catalogue ?? [], saved, events),
    [catalogue, saved, events],
  );
  const items = !catalogue
    ? null
    : mode === "saved"
      ? favourites
      : mode === "ideas"
        ? ideas.map((i) => i.place)
        : catalogue;
  const load = useCallback(
    async (query: string) => {
      const seq = ++request.current;
      setError(false);
      try {
        const rows = await cataloguePages(
          locale,
          () => seq === request.current,
          mode === "all" ? { q: query || undefined, deity: deity || undefined } : undefined,
        );
        if (seq === request.current) {
          retries.current = 0;
          setPage({ items: rows, locale, complete: mode !== "all", at: Date.now() });
        }
      } catch {
        if (seq === request.current) {
          setPage(null);
          setError(true);
        }
      }
    },
    [locale, deity, mode],
  );

  useEffect(() => {
    setPage(null);
    setVisible(HOME_BATCH);
    setError(false);
    const timer = setTimeout(() => void load(q.trim()), q ? 300 : 0);
    return () => {
      request.current++;
      clearTimeout(timer);
    };
  }, [q, load]);

  useEffect(() => {
    if (!error) return;
    const retry = () => void load(q.trim());
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") retry();
    });
    const timer =
      retries.current < 2
        ? setTimeout(() => {
            retries.current++;
            retry();
          }, 30000)
        : undefined;
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [error, load, q]);
  const history = recent
    .map((s) => catalogue?.find((p) => p.slug === s))
    .filter((p): p is TempleSummary => !!p);
  return (
    <Screen
      testID="temples-screen"
      topInset
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        setRevision((x) => x + 1);
        await load(q.trim());
        setRefreshing(false);
      }}
    >
      <View style={{ width: "100%", maxWidth: 820, alignSelf: "center", gap: space.lg }}>
        <HomeHeader />
        <SearchBox
          value={q}
          onChange={(v) => {
            setMode("all");
            setQ(v);
          }}
        />

        {!q && !deity && (
          <>
            <NextVisit revision={revision} />
            <Button kind="secondary" label={t("yatra.title")} onPress={() => router.push("/my-yatra")} />
          </>
        )}
        <SegmentTabs
          wrap
          label={t("discover.explore")}
          items={[
            { key: "all", label: t("discover.explore") },
            { key: "saved", label: t("discover.saved") + " · " + saved.length },
            { key: "ideas", label: t("discover.ideas") },
          ]}
          value={mode}
          onChange={(v) => {
            setQ("");
            setDeity("");
            setMode(v);
          }}
        />
        {!q && !deity && mode === "all" && (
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
            <QuickTile
              icon={<PersonIcon color={c.primary} />}
              label={t("circle.title")}
              onPress={() => router.push("/circle")}
            />
          </View>
        )}

        {!q && !deity && mode === "all" && history.length > 0 && (
          <View style={{ gap: space.xs }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
              }}
            >
              <Heading level={3}>{t("journey.recent")}</Heading>
              <Pressable
                accessibilityRole="button"
                style={{ minHeight: 48, minWidth: 48, justifyContent: "center" }}
                onPress={() => setRecent([])}
              >
                <Text style={{ color: c.primary }}>{t("journey.clear")}</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {history.map((p) => (
                <Link key={p.slug} href={{ pathname: "/temples/[slug]", params: { slug: p.slug } }} asChild>
                  <Pressable
                    style={{
                      minHeight: 48,
                      maxWidth: "100%",
                      padding: space.md,
                      borderRadius: radius.md,
                      backgroundColor: c.accentSoft,
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ color: c.primary, fontWeight: "600" }}>
                      {p.name}
                      {p.bookingMode === "DEMO" ? " · " + t("search.demoBadge") : ""} ›
                    </Text>
                  </Pressable>
                </Link>
              ))}
            </View>
          </View>
        )}
        {mode === "saved" && (
          <View
            style={{
              backgroundColor: c.accentSoft,
              padding: space.lg,
              gap: space.sm,
              borderRadius: radius.lg,
            }}
          >
            <Heading level={2}>{t("discover.saved")}</Heading>
            <Small>{t("discover.local")}</Small>
            {cacheError && <Notice tone="error">{t("journey.failed")}</Notice>}
            {storageError && <Button label={t("common.retry")} onPress={() => void restore()} />}
            {items && items.length > 0 && (
              <Button
                label={t("app.quickTrip")}
                onPress={() =>
                  router.push({
                    pathname: "/trip",
                    params: {
                      temples: items.length <= TRIP_MAX_TEMPLES ? items.map((x) => x.slug).join(",") : "",
                    },
                  })
                }
              />
            )}
          </View>
        )}
        {mode === "ideas" && <Small>{t("discover.why")}</Small>}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            justifyContent: "space-between",
          }}
        >
          {items && (
            <Heading level={2} accessibilityLiveRegion="polite">
              {items.length === 1 ? t("search.resultsOne") : t("search.results", { count: items.length })}
            </Heading>
          )}
          {q || deity ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setQ("");
                setDeity("");
              }}
              style={{ minHeight: 48, justifyContent: "center" }}
            >
              <Text style={{ color: c.primary, fontWeight: "600" }}>{t("search.clearFilters")}</Text>
            </Pressable>
          ) : null}
        </View>
        {mode === "all" && deities.length > 0 && (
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

        {error && (
          <>
            <Notice tone="error">{t("web.apiUnavailable")}</Notice>
            {!q && !deity && mode !== "ideas" && <OfflineTemples saved={saved} />}
            <Button label={t("common.retry")} onPress={() => void load(q.trim())} />
          </>
        )}
        {!items && !error && <Skeleton label={t("bookings.loading")} />}

        {items?.length === 0 && <Body>{t(mode === "all" ? "search.noResults" : "discover.empty")}</Body>}
        {items?.slice(0, visible).map((temple, index) => {
          const idea = mode === "ideas" ? ideas[index] : null;
          const event = dates.get(temple.slug);
          return (
            <View
              key={temple.id}
              style={{
                ...cardShadow,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
                borderRadius: radius.lg,
                padding: space.xs,
              }}
            >
              <Link href={{ pathname: "/temples/[slug]", params: { slug: temple.slug } }} asChild>
                <Pressable
                  accessibilityRole="link"
                  style={{
                    padding: space.md,
                    borderWidth: 0,
                    borderColor: c.border,
                    borderRadius: radius.lg,
                    backgroundColor: c.surface,
                    gap: space.sm,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    {temple.image ? (
                      <Image
                        source={commonsSource(temple.image.url, 330)}
                        accessibilityIgnoresInvertColors
                        alt={temple.image.alt}
                        style={{
                          width: 98,
                          height: 106,
                          borderRadius: radius.md,
                          backgroundColor: c.surfaceMuted,
                        }}
                      />
                    ) : (
                      <View
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                        style={{
                          width: 82,
                          height: 86,
                          borderRadius: radius.md,
                          backgroundColor: c.surfaceMuted,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <TempleIcon color={c.primary} size={40} />
                      </View>
                    )}
                    <View style={{ flex: 1, gap: space.xs }}>
                      {temple.bookingMode === "DEMO" && (
                        <Badge label={t("search.demoBadge")} tone="warning" />
                      )}
                      <Heading level={2} style={{ fontSize: 19, lineHeight: 24 }}>
                        {temple.name}
                      </Heading>
                      <Small>
                        {temple.city}, {stateName(temple.stateCode, locale)}
                      </Small>
                    </View>
                    <Text aria-hidden style={{ color: c.primary, fontSize: 22 }}>
                      ›
                    </Text>
                  </View>
                  {idea?.city && <Small>{t("discover.city", { city: temple.city })}</Small>}
                  {idea?.deity && (
                    <Small>{t("discover.deity", { deity: deityName(idea.deity, locale) })}</Small>
                  )}
                  {mode !== "all" && event && <FestivalLine event={event} />}
                  {temple.shortDescription ? <Body numberOfLines={2}>{temple.shortDescription}</Body> : null}
                  <CrowdPill slug={temple.slug} />
                </Pressable>
              </Link>
              <SaveTemple slug={temple.slug} name={temple.name} />
            </View>
          );
        })}
        {items && items.length > visible && (
          <Button
            kind="secondary"
            label={t("common.loadMore")}
            onPress={() => setVisible((n) => n + HOME_BATCH)}
          />
        )}
      </View>
    </Screen>
  );
}
