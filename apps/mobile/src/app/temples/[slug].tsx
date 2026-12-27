import { SaveTemple, TempleFestivals, useDiscovery } from "@/components/discovery";
import type { PublicTempleProfile, TimingRow } from "@mds/contracts";
import { deityName, type MessageKey } from "@mds/i18n";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react";
import { Image, Linking, Pressable, type ScrollView, View } from "react-native";
import { Availability } from "@/components/availability";
import { CrowdStatusCard, useOutlook } from "@/components/crowd-forecast";
import { EmergencyBanner, CrowdAlerts } from "@/components/crowd-outlook";
import { CrowdPill } from "@/components/crowd-pill";
import { ClockIcon, PinIcon, VeenaIcon } from "@/components/icons";
import {
  ActionList,
  Badge,
  Body,
  Button,
  Loading,
  Card,
  Collapsible,
  Heading,
  Hero,
  Notice,
  Screen,
  SegmentTabs,
  Skeleton,
  Small,
  Text,
} from "@/components/ui";
import { WEB_URL } from "@/lib/config";
import { formatDate, formatTime, stateName } from "@/lib/format";
import { openingState } from "@/lib/opening";
import { commonsSource } from "@/lib/images";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { radius, space, useColors } from "@/lib/theme";

type T = ReturnType<typeof useI18n>["t"];

/** "Open now · closes 9:00 PM" or "Closed · opens 4:00 PM / tomorrow 5:00 AM / Sat 8:00 AM". */
function openingText(t: T, rows: readonly TimingRow[]): { text: string; open: boolean } | null {
  const st = openingState(rows);
  if (!st) return null;
  if (st.open) return { open: true, text: t("temple.openNow", { time: formatTime(st.closes) }) };
  const time = formatTime(st.opens);
  const when =
    st.inDays === 0
      ? time
      : st.inDays === 1
        ? t("temple.tomorrowAt", { time })
        : `${t(`day.${st.day}` as MessageKey)} ${time}`;
  return { open: false, text: t("temple.closedNow", { when }) };
}

function daysLabel(t: ReturnType<typeof useI18n>["t"], days: number[]): string {
  return days.length === 7 ? t("day.everyDay") : days.map((d) => t(`day.${d}` as MessageKey)).join(", ");
}

export default function TempleScreen() {
  const { slug, tab: initialTab } = useLocalSearchParams<{ slug: string; tab?: string }>();
  const { t, locale } = useI18n();
  const c = useColors();
  const [temple, setTemple] = useState<PublicTempleProfile | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [tab, setTab] = useState<"about" | "book" | "crowd" | "timings" | "rules">(
    initialTab === "book" || initialTab === "crowd" ? initialTab : "about",
  );
  const { remember } = useDiscovery();
  const [retry, setRetry] = useState(0);
  const navigation = useNavigation();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const tabsY = useRef(0);
  const [scrolled, setScrolled] = useState(false);
  const name = temple ? (temple.content.texts[temple.textsLocale] ?? temple.content.texts.en).name : null;

  // The title bar shows the temple's name once its big title has scrolled away.
  useEffect(() => {
    navigation.setOptions({ title: scrolled && name ? name : t("app.temple") });
  }, [navigation, scrolled, name, t]);

  useEffect(() => {
    let current = true;
    setState("loading");
    setTemple(null);
    api
      .GET("/v1/catalog/temples/{slug}", { params: { path: { slug }, query: { locale } } })
      .then(({ data, response }) => {
        if (!current) return;
        if (data) {
          remember(slug);
          setTemple(data);
          setState("ok");
        } else setState(response.status === 404 ? "missing" : "error");
      })
      .catch(() => {
        if (current) setState("error");
      });
    return () => {
      current = false;
    };
  }, [slug, locale, remember, retry]);

  if (state === "loading")
    return (
      <Screen>
        <Skeleton kind="page" label={t("bookings.loading")} />
      </Screen>
    );
  if (!temple)
    return (
      <Screen>
        <Notice tone="error">
          {state === "missing" ? t("temple.notFoundBody") : t("web.apiUnavailable")}
        </Notice>
        {state === "error" && <Button label={t("common.retry")} onPress={() => setRetry((v) => v + 1)} />}
      </Screen>
    );

  const d = temple.content;
  const texts = d.texts[temple.textsLocale] ?? d.texts.en;
  // Place names in the app language when translated (ADR-053); English otherwise.
  const city = texts.place?.city ?? d.location.city;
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
  const hours = openingText(t, d.timings);
  const directions = () =>
    open(`https://www.google.com/maps/dir/?api=1&destination=${d.location.lat},${d.location.lng}`);
  const showSection = (key: typeof tab) => {
    setTab(key);
    setTimeout(
      () => scroller.current?.scrollTo({ y: Math.max(0, tabsY.current - space.md), animated: true }),
      50,
    );
  };
  const officialUrl = mode === "EXTERNAL_OFFICIAL" ? d.links.officialBookingUrl : undefined;
  const footer = bookable ? (
    <Button label={t("temple.tabBook")} onPress={() => showSection("book")} />
  ) : officialUrl ? (
    <Button label={t("temple.bookOfficial")} onPress={() => open(officialUrl)} />
  ) : undefined;

  return (
    <Screen
      testID="temple-screen"
      scrollRef={scroller}
      footer={footer}
      onScrollY={(y) => setScrolled(y > 260)}
    >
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
      <Hero title={texts.name} subtitle={`${city}, ${stateName(d.location.stateCode, locale)}`}>
        <Text style={{ color: c.text, fontSize: 16, lineHeight: 23 }}>{texts.shortDescription}</Text>
        {d.deities.length > 0 && (
          <Text style={{ color: c.textMuted, fontWeight: "600", fontSize: 14 }}>
            {d.deities.map((x) => deityName(x, locale)).join(" · ")}
          </Text>
        )}
        {temple.textsLocale !== locale && (
          <Text style={{ color: c.textMuted, fontSize: 14 }}>{t("web.contentLanguageNote")}</Text>
        )}
        {temple.textsMachineTranslated && (
          <Text testID="machine-translation-note" style={{ color: c.textMuted, fontSize: 14 }}>
            {t("web.machineTranslationNote")}
          </Text>
        )}
      </Hero>
      <SaveTemple slug={temple.slug} name={texts.name} />
      {mode !== "DEMO" && (
        <Button
          kind="secondary"
          label={t("passport.add")}
          onPress={() => router.push({ pathname: "/passport", params: { temple: temple.slug } })}
        />
      )}

      <Card testID="temple-today" style={{ gap: space.md }}>
        <Heading level={3}>{t("temple.today")}</Heading>
        {hours && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <ClockIcon color={hours.open ? c.success : c.danger} />
            <Text
              style={{
                color: hours.open ? c.success : c.danger,
                fontWeight: "700",
                fontSize: 15,
                flexShrink: 1,
              }}
            >
              {hours.text}
            </Text>
          </View>
        )}
        <EmergencyBanner slug={temple.slug} />
        <CrowdPill slug={temple.slug} />
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <QuickButton
            icon={<PinIcon color={c.primary} />}
            label={t("temple.directions")}
            onPress={directions}
          />
          <QuickButton
            icon={<VeenaIcon color={c.primary} size={20} />}
            label={t("narad.fab")}
            onPress={() =>
              router.push({ pathname: "/narad", params: { temple: temple.slug, templeName: texts.name } })
            }
          />
        </View>
      </Card>

      <ActionList
        items={[
          {
            label: t("bestTime.link"),
            role: "link",
            onPress: () => router.push({ pathname: "/best-time/[slug]", params: { slug: temple.slug } }),
          },
          {
            label: t("trip.addToTrip"),
            role: "link",
            onPress: () => router.push({ pathname: "/trip", params: { temples: temple.slug } }),
          },
        ]}
      />

      <View onLayout={(e) => (tabsY.current = e.nativeEvent.layout.y)}>
        <SegmentTabs wrap label={t("temple.sections")} items={tabs} value={tab} onChange={setTab} />
      </View>

      {tab === "about" && (
        <>
          <Card>
            <Heading level={2}>{t("temple.about")}</Heading>
            <Body>{texts.about}</Body>
          </Card>
          <TempleFestivals key={temple.slug} slug={temple.slug} />
          {texts.visitingTips && (
            <Card>
              <Heading level={2}>{t("temple.visitingTips")}</Heading>
              <Body>{texts.visitingTips}</Body>
            </Card>
          )}
          <Collapsible title={t("temple.gettingThere")} initiallyOpen>
            <Body>
              {texts.place?.addressLine ?? d.location.addressLine}
              {"\n"}
              {city} {d.location.pincode}
            </Body>
            {d.visitorGuide && (
              <>
                <Body>
                  {t("temple.guide.travel", { rail: d.visitorGuide.rail, airport: d.visitorGuide.airport })}
                </Body>
                <Small>{t("temple.guide.onward")}</Small>
                {d.visitorGuide.festival && (
                  <Body>{t("temple.guide.festival", { name: d.visitorGuide.festival.name })}</Body>
                )}
                {d.visitorGuide.aarti && (
                  <Body>{t("temple.guide.aarti", { times: d.visitorGuide.aarti.times.join(" · ") })}</Body>
                )}
                {d.visitorGuide.advice && <Body>{t(`temple.guide.${d.visitorGuide.advice.code}`)}</Body>}
              </>
            )}
            <Button kind="secondary" label={t("temple.openGoogleMaps")} onPress={directions} />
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
            <Collapsible title={t("temple.facilities")} initiallyOpen>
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
          <CrowdNow slug={temple.slug} />
          <Button
            label={t("outlook.open")}
            onPress={() => router.push({ pathname: "/crowd/[slug]", params: { slug: temple.slug } })}
          />
        </>
      )}

      {tab === "timings" && (
        <Card>
          <Heading level={2}>{t("temple.timings")}</Heading>
          {d.timings.map((r: TimingRow, i) => (
            <View key={i} style={{ gap: 2 }}>
              <Body style={{ fontWeight: "600" }}>{texts.timingLabels?.[i] ?? r.label}</Body>
              <Small>
                {daysLabel(t, r.days)} · {formatTime(r.opens)} – {formatTime(r.closes)}
              </Small>
            </View>
          ))}
          {(texts.timingsNote ?? d.timingsNote) && <Small>{texts.timingsNote ?? d.timingsNote}</Small>}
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

/** Half-width outlined button with an icon, for the temple's "Today" card. */
function QuickButton({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: pressed ? c.surfaceMuted : c.background,
        paddingHorizontal: space.sm,
      })}
    >
      {icon}
      <Text style={{ color: c.text, fontWeight: "600", fontSize: 15 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The crowd-now card on the temple's Crowd section; the full forecast is one tap away. */
function CrowdNow({ slug }: { slug: string }) {
  const { t } = useI18n();
  const { data, error } = useOutlook(slug);
  if (!data)
    return error ? (
      <Notice tone="error">{t("outlook.error")}</Notice>
    ) : (
      <Loading label={t("outlook.loading")} />
    );
  return <CrowdStatusCard outlook={data.outlook} savedAt={data.savedAt} />;
}
