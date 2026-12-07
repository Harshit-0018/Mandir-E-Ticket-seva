import type { PublicTempleProfile, TimingRow } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Linking, Pressable, View } from "react-native";
import { Availability } from "@/components/availability";
import { CrowdCard } from "@/components/crowd-card";
import { CrowdAlerts, ForecastCard } from "@/components/crowd-outlook";
import {
  Badge,
  Body,
  Button,
  Card,
  Collapsible,
  Heading,
  Hero,
  Loading,
  Notice,
  Screen,
  SegmentTabs,
  Small,
  Text,
} from "@/components/ui";
import { WEB_URL } from "@/lib/config";
import { formatDate, formatTime, stateName } from "@/lib/format";
import { commonsSource } from "@/lib/images";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { radius, space, useColors } from "@/lib/theme";

function daysLabel(t: ReturnType<typeof useI18n>["t"], days: number[]): string {
  return days.length === 7 ? t("day.everyDay") : days.map((d) => t(`day.${d}` as MessageKey)).join(", ");
}

export default function TempleScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const c = useColors();
  const [temple, setTemple] = useState<PublicTempleProfile | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [tab, setTab] = useState<"about" | "book" | "crowd" | "timings" | "rules">("about");

  useEffect(() => {
    api
      .GET("/v1/catalog/temples/{slug}", { params: { path: { slug }, query: { locale } } })
      .then(({ data, response }) => {
        if (data) {
          setTemple(data);
          setState("ok");
        } else setState(response.status === 404 ? "missing" : "error");
      })
      .catch(() => setState("error"));
  }, [slug, locale]);

  if (state === "loading") return <Loading label={t("bookings.loading")} />;
  if (!temple)
    return (
      <Screen>
        <Notice tone="error">
          {state === "missing" ? t("temple.notFoundBody") : t("web.apiUnavailable")}
        </Notice>
      </Screen>
    );

  const d = temple.content;
  const texts = d.texts[temple.textsLocale] ?? d.texts.en;
  const bookable = temple.bookingMode === "NATIVE" || temple.bookingMode === "DEMO";
  const tabs = [
    { key: "about" as const, label: t("temple.about") },
    { key: "book" as const, label: bookable ? t("temple.tabBook") : t("temple.tabBooking") },
    { key: "crowd" as const, label: t("temple.tabCrowd") },
    ...(d.timings.length ? [{ key: "timings" as const, label: t("temple.timings") }] : []),
    ...(texts.rules || texts.dressCode ? [{ key: "rules" as const, label: t("temple.tabRules") }] : []),
  ];
  const photo = d.media.find((m) => m.primary) ?? d.media[0];
  const mode = temple.bookingMode;
  const open = (url: string) => void Linking.openURL(url);

  return (
    <Screen testID="temple-screen">
      {photo && (
        <View style={{ gap: space.xs }}>
          <Image
            source={commonsSource(photo.url, 960)}
            alt={photo.alt}
            accessibilityIgnoresInvertColors
            style={{
              width: "100%",
              aspectRatio: 4 / 3,
              borderRadius: radius.lg,
              backgroundColor: c.surfaceMuted,
            }}
          />
          <Pressable accessibilityRole="link" onPress={() => open(photo.sourcePageUrl)}>
            <Small>{t("temple.photoCredit", { credit: photo.credit, licence: photo.licence })}</Small>
          </Pressable>
        </View>
      )}
      {mode === "DEMO" && <Notice>{t("temple.demoBanner")}</Notice>}
      {mode === "DEMO" && <Badge label={t("search.demoBadge")} tone="warning" />}
      <Hero title={texts.name} subtitle={`${d.location.city}, ${stateName(d.location.stateCode, locale)}`}>
        <Text style={{ color: c.onBrand, fontSize: 16, lineHeight: 23 }}>{texts.shortDescription}</Text>
        {d.deities.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            {d.deities.map((deity) => (
              <Text
                key={deity}
                style={{
                  backgroundColor: c.accent,
                  color: c.onAccent,
                  fontWeight: "600",
                  fontSize: 14,
                  paddingHorizontal: space.md,
                  paddingVertical: 2,
                  borderRadius: 999,
                  overflow: "hidden",
                }}
              >
                {deity}
              </Text>
            ))}
          </View>
        )}
        {temple.textsLocale !== locale && (
          <Text style={{ color: c.onBrandMuted, fontSize: 14 }}>{t("web.contentLanguageNote")}</Text>
        )}
      </Hero>

      <View style={{ flexDirection: "row", gap: space.sm }}>
        {(mode === "NATIVE" || mode === "DEMO") && (
          <View style={{ flex: 1 }}>
            <Button label={t("temple.tabBook")} onPress={() => setTab("book")} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Button
            kind="secondary"
            label={t("narad.fab")}
            accessibilityHint={t("narad.fabTemple")}
            onPress={() =>
              router.push({ pathname: "/narad", params: { temple: temple.slug, templeName: texts.name } })
            }
          />
        </View>
      </View>

      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Button
            kind="secondary"
            label={t("bestTime.link")}
            onPress={() => router.push({ pathname: "/best-time/[slug]", params: { slug: temple.slug } })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            kind="secondary"
            label={t("trip.addToTrip")}
            onPress={() => router.push({ pathname: "/trip", params: { temples: temple.slug } })}
          />
        </View>
      </View>

      <SegmentTabs label={t("temple.sections")} items={tabs} value={tab} onChange={setTab} />

      {tab === "about" && (
        <>
          <Card>
            <Heading level={2}>{t("temple.about")}</Heading>
            <Body>{texts.about}</Body>
          </Card>
          {texts.visitingTips && (
            <Card>
              <Heading level={2}>{t("temple.visitingTips")}</Heading>
              <Body>{texts.visitingTips}</Body>
            </Card>
          )}
          <Collapsible title={t("temple.gettingThere")} initiallyOpen>
            <Body>
              {d.location.addressLine}
              {"\n"}
              {d.location.city} {d.location.pincode}
            </Body>
            <Button
              kind="secondary"
              label={t("temple.openGoogleMaps")}
              onPress={() =>
                open(`https://www.google.com/maps/dir/?api=1&destination=${d.location.lat},${d.location.lng}`)
              }
            />
            {d.gates.length > 0 && (
              <View style={{ gap: space.xs, marginTop: space.sm }}>
                <Heading level={3}>{t("temple.gates")}</Heading>
                {d.gates.map((g) => (
                  <View
                    key={g.key}
                    style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm }}
                  >
                    <Body style={{ fontWeight: "600" }}>{g.name}</Body>
                    <Badge
                      label={g.accessible ? t("temple.stepFree") : t("temple.hasSteps")}
                      tone={g.accessible ? "success" : "neutral"}
                    />
                  </View>
                ))}
              </View>
            )}
          </Collapsible>
          {d.facilities.length > 0 && (
            <Collapsible title={t("temple.facilities")}>
              {d.facilities.map((f) => (
                <Body key={f.type}>
                  {f.available ? "✓ " : "✕ "}
                  {t(`facility.${f.type}` as MessageKey)}
                  {!f.available ? ` (${t("temple.notAvailable")})` : ""}
                  {f.note ? ` — ${f.note}` : ""}
                </Body>
              ))}
            </Collapsible>
          )}
          {texts.accessibility && (
            <Collapsible title={t("temple.accessibility")}>
              <Body>{texts.accessibility}</Body>
            </Collapsible>
          )}
          <Collapsible title={t("temple.sources")}>
            {d.sources.map((src) => (
              <View key={src.key}>
                <Body>{src.title}</Body>
                <Small>
                  {t(`sourceType.${src.type}` as MessageKey)} · {formatDate(src.capturedAt, locale)}
                </Small>
              </View>
            ))}
          </Collapsible>
        </>
      )}

      {tab === "book" &&
        (mode === "NATIVE" || mode === "DEMO" ? (
          <Availability slug={temple.slug} demo={mode === "DEMO"} />
        ) : mode === "EXTERNAL_OFFICIAL" && d.links.officialBookingUrl ? (
          <Card>
            <Body>{t("temple.bookOfficialNote")}</Body>
            <Button label={t("temple.bookOfficial")} onPress={() => open(d.links.officialBookingUrl!)} />
          </Card>
        ) : (
          <Notice>{t("temple.infoOnlyNote")}</Notice>
        ))}

      {tab === "crowd" && (
        <>
          <CrowdAlerts slug={temple.slug} />
          <CrowdCard slug={temple.slug} />
          <ForecastCard slug={temple.slug} />
        </>
      )}

      {tab === "timings" && (
        <Card>
          <Heading level={2}>{t("temple.timings")}</Heading>
          {d.timings.map((r: TimingRow, i) => (
            <View key={i} style={{ gap: 2 }}>
              <Body style={{ fontWeight: "600" }}>{r.label}</Body>
              <Small>
                {daysLabel(t, r.days)} · {formatTime(r.opens)} – {formatTime(r.closes)}
              </Small>
            </View>
          ))}
          {d.timingsNote && <Small>{d.timingsNote}</Small>}
        </Card>
      )}

      {tab === "rules" && (
        <Card>
          <Heading level={2}>{t("temple.rules")}</Heading>
          {texts.rules && <Body>{texts.rules}</Body>}
          {texts.dressCode && (
            <Body>
              {t("temple.dressCode")}: {texts.dressCode}
            </Body>
          )}
        </Card>
      )}

      <Button
        kind="secondary"
        label={t("app.openOnWebsite")}
        accessibilityHint={t("app.openOnWebsiteHint")}
        onPress={() => open(`${WEB_URL}${locale === "en" ? "" : `/${locale}`}/temples/${temple.slug}`)}
      />
    </Screen>
  );
}
