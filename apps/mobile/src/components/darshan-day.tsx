import { showDemoQueue, type Booking, type PublicTempleProfile } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router, Stack } from "expo-router";
import { type ReactNode, useState, useEffect } from "react";
import { View, Pressable, Linking } from "react-native";
import { dayPhase } from "@/lib/darshan-day";
import { formatDate, formatTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { space, radius, useColors } from "@/lib/theme";
import { CrowdStatusCard, useOutlook } from "./crowd-forecast";
import { CrowdAlerts, EmergencyBanner } from "./crowd-outlook";
import { DemoLine } from "./demo-line";
import { TempleIcon, PinIcon, VeenaIcon, ClockIcon } from "./icons";
import { Body, Button, Card, Heading, Notice, Small, Text, untilText, Skeleton } from "./ui";

function Guide({
  slug,
  profile,
  loading,
}: {
  slug: string;
  profile: PublicTempleProfile | null;
  loading: boolean;
}) {
  const { t, locale } = useI18n();
  const { data, error } = useOutlook(slug);
  const text = profile && (profile.content.texts[profile.textsLocale] ?? profile.content.texts.en);
  const facilities = profile?.content.facilities ?? [];
  return (
    <>
      <CrowdAlerts slug={slug} />
      {data ? (
        <CrowdStatusCard outlook={data.outlook} savedAt={data.savedAt} />
      ) : error ? (
        <Notice>{t("outlook.error")}</Notice>
      ) : (
        <Skeleton label={t("outlook.loading")} />
      )}
      <Button
        kind="secondary"
        label={t("outlook.open")}
        onPress={() => router.push({ pathname: "/crowd/[slug]", params: { slug } })}
      />
      {loading ? (
        <Skeleton label={t("common.loading")} />
      ) : !text || !profile ? (
        <Notice>{t("web.apiUnavailable")}</Notice>
      ) : (
        <Card>
          <Body>{text.place?.addressLine ?? profile.content.location.addressLine}</Body>
          {profile.textsLocale !== locale && <Small>{t("web.contentLanguageNote")}</Small>}
          {profile.textsMachineTranslated && <Small>{t("web.machineTranslationNote")}</Small>}
          {(
            [
              ["temple.visitingTips", text.visitingTips],
              ["temple.rulesLabel", text.rules],
              ["temple.dressCode", text.dressCode],
              ["temple.accessibility", text.accessibility],
            ] as const
          ).map(([key, value]) =>
            value ? (
              <View key={key} style={{ gap: 4 }}>
                <Heading level={3}>{t(key)}</Heading>
                <Body>{value}</Body>
              </View>
            ) : null,
          )}
          {facilities.length > 0 && <Heading level={3}>{t("temple.facilities")}</Heading>}
          {facilities.map((f) => (
            <Body key={f.type}>
              {t(`facility.${f.type}` as MessageKey)}
              {!f.available ? " · " + t("temple.notAvailable") : ""}
              {f.note ? " · " + f.note : ""}
            </Body>
          ))}
          <Button
            kind="secondary"
            label={text.name}
            onPress={() => router.push({ pathname: "/temples/[slug]", params: { slug } })}
          />
        </Card>
      )}
    </>
  );
}

type Panel = "pass" | "queue" | "guide";
export function DarshanDay({
  booking: b,
  now,
  online,
  children,
}: {
  booking: Booking;
  now: number;
  online: boolean;
  children: ReactNode;
}) {
  const { t, locale } = useI18n();
  const c = useColors(),
    s = b.slot,
    temple = s.temple;
  const [selected, select] = useState<Panel>("pass");
  const [profile, setProfile] = useState<PublicTempleProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mapError, setMapError] = useState(false);
  const queue = online && showDemoQueue(b, now);
  const panel = !online || (!queue && selected === "queue") ? "pass" : selected;
  useEffect(() => {
    let active = true;
    if (!online) {
      select("pass");
      return;
    }
    setLoading(true);
    api
      .GET("/v1/catalog/temples/{slug}", { params: { path: { slug: temple.slug }, query: { locale } } })
      .then(({ data }) => {
        if (active) setProfile(data?.id === temple.id ? data : null);
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [temple.id, temple.slug, online, locale]);
  const start = untilText(t, s.startsAt, now);
  const loc = profile?.content.location;
  const destination = loc ? `${loc.lat},${loc.lng}` : temple.name;
  const people = b.pax === 1 ? t("bookings.person") : t("bookings.people", { count: b.pax });
  const tabs: Panel[] = queue ? ["pass", "queue", "guide"] : ["pass", "guide"];
  return (
    <>
      <Stack.Screen options={{ title: t("dayMode.title") }} />
      {online && <EmergencyBanner slug={temple.slug} />}
      <View
        testID="darshan-day"
        style={{ gap: space.sm, backgroundColor: c.primary, padding: space.lg, borderRadius: radius.lg }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TempleIcon color={c.onPrimary} size={20} />
          <Text style={{ flex: 1, color: c.onPrimary, fontSize: 14, fontWeight: "600" }}>
            {formatDate(s.localDate, locale)}
            {temple.bookingMode === "DEMO" ? " · " + t("search.demoBadge") : ""}
          </Text>
        </View>
        <Heading style={{ color: c.onPrimary }}>{temple.name}</Heading>
        <Text style={{ color: c.onPrimary, fontSize: 15 }}>
          {s.darshanType.name} · {people}
        </Text>
        <View style={{ borderTopWidth: 1, borderColor: c.onPrimary, opacity: 0.35, marginVertical: 4 }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <ClockIcon color={c.onPrimary} size={18} />
          <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: "700" }}>
            {formatTime(s.localStart)} – {formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd)} IST
          </Text>
          <Text style={{ color: c.onPrimary, fontWeight: "600", fontSize: 14 }}>
            {dayPhase(b, now) === "before" && start
              ? t("bookings.startsIn", { time: start })
              : t("dayMode.during")}
          </Text>
        </View>
      </View>
      {online && (
        <>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {(["directions", "narad"] as const).map((action) => (
              <Pressable
                key={action}
                accessibilityRole="button"
                onPress={() => {
                  if (action === "narad")
                    router.push({
                      pathname: "/narad",
                      params: { temple: temple.slug, templeName: temple.name },
                    });
                  else {
                    setMapError(false);
                    void Linking.openURL(
                      "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(destination),
                    ).catch(() => setMapError(true));
                  }
                }}
                style={({ pressed }) => ({
                  flexGrow: 1,
                  flexBasis: 138,
                  minHeight: 48,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  backgroundColor: pressed ? c.surfaceMuted : c.surface,
                  borderWidth: 1,
                  borderColor: c.border,
                  borderRadius: radius.md,
                  padding: 8,
                })}
              >
                {action === "narad" ? <VeenaIcon color={c.primary} /> : <PinIcon color={c.primary} />}
                <Text style={{ fontSize: 15, fontWeight: "600", color: c.primary, flexShrink: 1 }}>
                  {t(action === "narad" ? "narad.fab" : "temple.directions")}
                </Text>
              </Pressable>
            ))}
          </View>
          {mapError && <Notice>{t("dayMode.mapError")}</Notice>}
          <View
            accessibilityRole="tablist"
            accessibilityLabel={t("dayMode.title")}
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 4,
              backgroundColor: c.surfaceMuted,
              borderRadius: radius.lg,
              padding: 4,
            }}
          >
            {tabs.map((key) => (
              <Pressable
                key={key}
                accessibilityRole="tab"
                aria-selected={key === panel}
                accessibilityState={{ selected: key === panel }}
                onPress={() => select(key)}
                style={{
                  flexGrow: 1,
                  flexBasis: 84,
                  paddingHorizontal: 4,
                  paddingVertical: 8,
                  minHeight: 48,
                  justifyContent: "center",
                  alignItems: "center",
                  borderRadius: radius.md,
                  backgroundColor: key === panel ? c.primary : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "600",
                    textAlign: "center",
                    color: key === panel ? c.onPrimary : c.text,
                  }}
                >
                  {t(`dayMode.${key}`)}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {queue && (
        <DemoLine id={b.ref} pax={b.pax} collapsed={panel !== "queue"} onOpen={() => select("queue")} />
      )}
      {panel === "pass" && children}
      {panel === "guide" && <Guide slug={temple.slug} profile={profile} loading={loading} />}
    </>
  );
}
