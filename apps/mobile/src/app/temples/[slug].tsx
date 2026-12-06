import type { PublicTempleProfile, TimingRow } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Linking, Pressable, View } from "react-native";
import { Availability } from "@/components/availability";
import { CrowdCard } from "@/components/crowd-card";
import { CrowdAlerts, ForecastCard } from "@/components/crowd-outlook";
import { Badge, Body, Button, Card, Heading, Loading, Notice, Screen, Small } from "@/components/ui";
import { WEB_URL } from "@/lib/config";
import { commonsThumb, formatTime, stateName } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { space, useColors } from "@/lib/theme";

function daysLabel(t: ReturnType<typeof useI18n>["t"], days: number[]): string {
  return days.length === 7 ? t("day.everyDay") : days.map((d) => t(`day.${d}` as MessageKey)).join(", ");
}

export default function TempleScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const c = useColors();
  const [temple, setTemple] = useState<PublicTempleProfile | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");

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
  const photo = d.media.find((m) => m.primary) ?? d.media[0];
  const mode = temple.bookingMode;
  const open = (url: string) => void Linking.openURL(url);

  return (
    <Screen testID="temple-screen">
      {photo && (
        <View style={{ gap: space.xs }}>
          <Image
            source={{ uri: commonsThumb(photo.url, 960) }}
            alt={photo.alt}
            accessibilityIgnoresInvertColors
            style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: c.surfaceMuted }}
          />
          <Pressable accessibilityRole="link" onPress={() => open(photo.sourcePageUrl)}>
            <Small>{t("temple.photoCredit", { credit: photo.credit, licence: photo.licence })}</Small>
          </Pressable>
        </View>
      )}
      {mode === "DEMO" && <Notice>{t("temple.demoBanner")}</Notice>}
      <View style={{ gap: space.xs }}>
        {mode === "DEMO" && <Badge label={t("search.demoBadge")} tone="warning" />}
        <Heading>{texts.name}</Heading>
        <Small>
          {d.location.city}, {stateName(d.location.stateCode, locale)}
        </Small>
        <Body>{texts.shortDescription}</Body>
        {temple.textsLocale !== locale && <Small>{t("web.contentLanguageNote")}</Small>}
      </View>

      <Button
        kind="secondary"
        label={t("narad.fabTemple")}
        onPress={() =>
          router.push({ pathname: "/narad", params: { temple: temple.slug, templeName: texts.name } })
        }
      />
      <CrowdAlerts slug={temple.slug} />
      <CrowdCard slug={temple.slug} />
      <ForecastCard slug={temple.slug} />

      {(mode === "NATIVE" || mode === "DEMO") && <Availability slug={temple.slug} demo={mode === "DEMO"} />}
      {mode === "EXTERNAL_OFFICIAL" && d.links.officialBookingUrl && (
        <Card>
          <Body>{t("temple.bookOfficialNote")}</Body>
          <Button label={t("temple.bookOfficial")} onPress={() => open(d.links.officialBookingUrl!)} />
        </Card>
      )}
      {mode === "INFO_ONLY" && <Notice>{t("temple.infoOnlyNote")}</Notice>}

      <Card>
        <Heading level={2}>{t("temple.about")}</Heading>
        <Body>{texts.about}</Body>
      </Card>

      {d.timings.length > 0 && (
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

      {(texts.rules || texts.dressCode) && (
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

      {texts.visitingTips && (
        <Card>
          <Heading level={2}>{t("temple.visitingTips")}</Heading>
          <Body>{texts.visitingTips}</Body>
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
