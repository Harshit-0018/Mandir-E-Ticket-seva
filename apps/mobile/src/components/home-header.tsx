import { dayPhase } from "@/lib/darshan-day";
import { useVisitTime } from "@/lib/use-visit-time";
import { savedPasses } from "@/lib/passes";
import type { Booking } from "@mds/contracts";
import { LOCALE_NAMES, type Locale } from "@mds/i18n";
import { Link, useFocusEffect } from "expo-router";
import { useState, useCallback } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { firstName, formatDate, formatTime } from "@/lib/format";
import { greeting } from "@/lib/journey";
import { nextVisit } from "@/lib/home";
import { useI18n } from "@/lib/i18n";
import { refreshPushLanguage } from "@/lib/push";
import { api, useSession } from "@/lib/session";
import { useColors, radius, space } from "@/lib/theme";
import { Ghats } from "./ghats";
import { TempleIcon, TicketIcon } from "./icons";
import { Skeleton, Choices, Heading, Small, Text, untilText } from "./ui";

export function HomeHeader() {
  const { locale, t, setLocale } = useI18n();
  const { session } = useSession();
  const time = useVisitTime();
  const hello = t(greeting(new Date(time).getHours()));
  const name = session.status === "signed-in" ? firstName(session.name) : "";
  const [open, setOpen] = useState(false);
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 360 || fontScale > 1.25;
  return (
    <View style={{ gap: space.sm, paddingTop: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <TempleIcon color={c.primary} size={28} />
        <Heading level={2} style={{ fontSize: 19, lineHeight: 26, flex: 1 }}>
          {t("app.name")}
        </Heading>
        {session.status === "signed-in" && (
          <Link href="/alerts" asChild>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t("alerts.title")}
              style={{
                width: 48,
                height: 48,
                justifyContent: "center",
                alignItems: "center",
                borderRadius: 24,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <Svg width={23} height={23} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M5.5 10a6.5 6.5 0 0 1 13 0c0 4.5 2.2 5.6 2.2 7H3.3c0-1.4 2.2-2.5 2.2-7ZM10 20a2.5 2.5 0 0 0 4 0M12 2v1.5"
                  stroke={c.primary}
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          </Link>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("web.language") + ", " + LOCALE_NAMES[locale]}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={{ minHeight: 48, minWidth: 48, justifyContent: "center" }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Svg width={19} height={19} viewBox="0 0 20 20" stroke={c.primary} strokeWidth={1.4} fill="none">
              <Circle cx="10" cy="10" r="8" />
              <Path d="M2 10H18M10 2C4 6 4 14 10 18C16 14 16 6 10 2Z" />
            </Svg>
            <Text style={{ fontSize: 14, fontWeight: "600", color: c.primary }}>{LOCALE_NAMES[locale]}</Text>
            <Svg width={12} height={12} viewBox="0 0 12 12">
              <Path
                d={open ? "M1 8L6 3L11 8" : "M1 4L6 9L11 4"}
                strokeWidth={1.6}
                stroke={c.primary}
                fill="none"
              />
            </Svg>
          </View>
        </Pressable>
      </View>
      {open && (
        <Choices<Locale>
          label={t("web.language")}
          options={["en", "hi", "ta", "te"]}
          value={locale}
          onChange={(l) => {
            setLocale(l);
            setOpen(false);
            void refreshPushLanguage(l);
          }}
          render={(l) => LOCALE_NAMES[l]}
        />
      )}
      <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={{ color: c.primary, fontWeight: "600", fontSize: 16 }}>
            {name ? hello + ", " + name : hello}
          </Text>
          <Heading
            style={{
              fontSize: locale === "en" ? 36 : locale === "ta" ? 22 : 28,
              lineHeight: locale === "ta" ? 32 : 40,
            }}
          >
            {t("app.homeTitle")}
          </Heading>
        </View>
        {!narrow && (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ width: locale === "ta" ? "44%" : "49%", maxWidth: 262, aspectRatio: 190 / 144 }}
          >
            <Ghats />
          </View>
        )}
      </View>
    </View>
  );
}

export function NextVisit({ revision, dashboard = false }: { revision: number; dashboard?: boolean }) {
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const { session } = useSession();
  const { locale, t } = useI18n();
  const c = useColors();
  const now = useVisitTime();
  const [cached, setCached] = useState(false);
  const [visit, setVisit] = useState<Booking | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      let expiry: ReturnType<typeof setTimeout> | undefined;
      setVisit(null);
      setPending(true);
      setFailed(false);
      setCached(false);
      if (session.status !== "signed-in") return;
      async function load() {
        try {
          const { data, response } = await api.GET("/v1/me/bookings", {
            params: { query: { when: "upcoming" } },
          });
          if (!active) return;
          if (!data && response.status >= 400 && response.status < 500) {
            setFailed(true);
            return;
          }
          if (!data) throw Error("Upcoming visits unavailable");
          setCached(false);
          const next = nextVisit(data?.items ?? [], Date.now());
          setVisit(next);
          if (next)
            expiry = setTimeout(
              () => {
                if (active) {
                  setVisit(null);
                  void load();
                }
              },
              Math.min(86400000, Math.max(1000, Date.parse(next.slot.endsAt) - Date.now())),
            );
        } catch {
          const saved = await savedPasses().catch(() => []);
          if (active) {
            setCached(true);
            setFailed(true);
            setVisit(
              nextVisit(
                saved
                  .filter((entry) => entry.pass && dayPhase(entry.booking, Date.now()))
                  .map((entry) => entry.booking),
                Date.now(),
              ),
            );
          }
        } finally {
          if (active) setPending(false);
        }
      }
      void load();
      return () => {
        active = false;
        clearTimeout(expiry);
      };
    }, [session, revision]),
  );
  if (!visit || Date.parse(visit.slot.endsAt) <= now || session.status !== "signed-in")
    return !dashboard ? null : pending ? (
      <Skeleton label={t("bookings.loading")} />
    ) : (
      <Small>{t(failed ? "bookings.error" : "yatra.none")}</Small>
    );
  const s = visit.slot;
  const countdown = untilText(t, s.startsAt, now);
  const date = t("book.when", {
    date: formatDate(s.localDate, locale),
    start: formatTime(s.localStart),
    end: formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd),
  });
  return (
    <Link href={{ pathname: "/bookings/[ref]", params: { ref: visit.ref } }} asChild>
      <Pressable
        accessibilityRole="link"
        testID="next-visit"
        style={{
          padding: space.md,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          borderLeftWidth: 4,
          borderLeftColor: c.primary,
          borderRadius: radius.lg,
        }}
      >
        <TicketIcon color={c.primary} size={27} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontWeight: "600", fontSize: 13, color: c.primary }}>
            {dayPhase(visit, now) ? t("dayMode.title") : t("app.nextVisit")}
            {s.temple.bookingMode === "DEMO" ? " · " + t("search.demoBadge") : ""}
          </Text>
          <Heading level={3}>{s.temple.name}</Heading>
          <Small>{date}</Small>
          <Text style={{ color: c.primary, fontWeight: "600", fontSize: 14 }}>
            {countdown ? t("bookings.startsIn", { time: countdown }) : t("dayMode.during")}
            {" · "}
            {t("journey.open")}
          </Text>
          {cached && <Small>{t("dayMode.saved")}</Small>}
        </View>
        <Text style={{ fontSize: 22, color: c.primary }}>›</Text>
      </Pressable>
    </Link>
  );
}
