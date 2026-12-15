import type { PublicTempleProfile } from "@mds/contracts";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import {
  BestTimeCard,
  CrowdStatusCard,
  HowWeKnow,
  NextHoursCard,
  useOutlook,
  WeekCard,
} from "@/components/crowd-forecast";
import { NotifyWhenLow } from "@/components/notify-low";
import { Button, Collapsible, Heading, Loading, Notice, Screen } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";

/**
 * Crowd forecast screen (ADR-051), in the order a devotee needs it: crowd now, waiting time and what to do;
 * the best time today; the next few hours; seven days on request; then booking and "notify me when crowd
 * is low" (ADR-054).
 */
export default function CrowdScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const { data, error } = useOutlook(slug);
  const [temple, setTemple] = useState<PublicTempleProfile | null>(null);

  useEffect(() => {
    api
      .GET("/v1/catalog/temples/{slug}", { params: { path: { slug }, query: { locale } } })
      .then(({ data: p }) => p && setTemple(p))
      .catch(() => undefined);
  }, [slug, locale]);

  if (!data) {
    return error ? (
      <Screen>
        <Notice tone="error">{t("outlook.error")}</Notice>
      </Screen>
    ) : (
      <Loading label={t("outlook.loading")} />
    );
  }
  const o = data.outlook;
  const name = temple ? (temple.content.texts[temple.textsLocale] ?? temple.content.texts.en).name : null;
  const mode = temple?.bookingMode;
  const official = mode === "EXTERNAL_OFFICIAL" ? temple?.content.links.officialBookingUrl : null;
  return (
    <Screen>
      {name && <Heading>{name}</Heading>}
      <CrowdStatusCard outlook={o} savedAt={data.savedAt} />
      <BestTimeCard outlook={o} />
      <NextHoursCard outlook={o} />
      <Collapsible title={t("outlook.week")}>
        <WeekCard outlook={o} />
      </Collapsible>
      {(mode === "NATIVE" || mode === "DEMO") && (
        <Button
          label={t("temple.tabBook")}
          onPress={() => router.push({ pathname: "/temples/[slug]", params: { slug, tab: "book" } })}
        />
      )}
      {official && (
        <Button
          label={`${t("outlook.officialCta")} ↗`}
          onPress={() => void WebBrowser.openBrowserAsync(official)}
        />
      )}
      <NotifyWhenLow slug={slug} level={o.now.level} />
      <Collapsible title={t("outlook.howTitle")}>
        <HowWeKnow outlook={o} />
      </Collapsible>
    </Screen>
  );
}
