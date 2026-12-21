import { dayPhase } from "@/lib/darshan-day";
import { useVisitTime } from "@/lib/use-visit-time";
import type { Booking, WaitlistEntry } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  DateBlock,
  Heading,
  Loading,
  Notice,
  Screen,
  SegmentTabs,
  Skeleton,
  Small,
  Text,
  untilText,
} from "@/components/ui";
import { formatClock, formatDate, formatTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { savedPasses } from "@/lib/passes";
import { reminderRevision, syncReminders } from "@/lib/reminders";
import { api, problemText, useSession } from "@/lib/session";
import { cardShadow, radius, space, useColors } from "@/lib/theme";

type When = "upcoming" | "past";

export default function BookingsScreen() {
  const c = useColors();
  const now = useVisitTime();
  const { t, locale } = useI18n();
  const { session } = useSession();
  const [when, setWhen] = useState<When>("upcoming");
  const [items, setItems] = useState<Booking[] | null>(null);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (session.status !== "signed-in") return;
    setError(null);
    try {
      const version = reminderRevision();
      const [b, w] = await Promise.all([
        api.GET("/v1/me/bookings", { params: { query: { when } } }),
        when === "upcoming" ? api.GET("/v1/me/waitlist") : Promise.resolve({ data: { items: [] } }),
      ]);
      if (!b.data) throw new Error("bookings");
      setItems(b.data.items);
      setWaitlist(w.data?.items ?? []);
      setOffline(false);
      if (when === "upcoming")
        void syncReminders(b.data.items, t, { complete: true, version }).catch(() => undefined);
    } catch {
      // No connection: show the bookings saved on this phone.
      setOffline(true);
      setItems(when === "upcoming" ? (await savedPasses()).map((s) => s.booking) : []);
    }
  }, [session.status, when, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function leave(id: string) {
    const { data, error: err } = await api.POST("/v1/waitlist/{entryId}/leave", {
      params: { path: { entryId: id } },
    });
    if (data) setWaitlist((xs) => xs.map((x) => (x.id === id ? data : x)));
    else setError(problemText(err, t("web.apiUnavailable")));
  }

  if (session.status === "loading") return <Loading label={t("bookings.loading")} />;
  if (session.status === "signed-out")
    return (
      <Screen>
        <Body>{t("bookings.signInToSee")}</Body>
        <Button label={t("account.signIn")} onPress={() => router.push("/sign-in")} />
      </Screen>
    );

  const slotWhen = (s: Booking["slot"]) =>
    t("book.when", {
      date: formatDate(s.localDate, locale),
      start: formatTime(s.localStart),
      end: formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd),
    });

  return (
    <Screen
      testID="bookings-screen"
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <SegmentTabs
        label={t("app.show")}
        items={[
          { key: "upcoming" as const, label: t("bookings.upcoming") },
          { key: "past" as const, label: t("bookings.past") },
        ]}
        value={when}
        onChange={(w) => {
          setItems(null);
          setWhen(w);
        }}
      />
      {offline && <Notice>{t("app.offlineBookings")}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      {waitlist.length > 0 && (
        <View style={{ gap: space.md }}>
          <Heading level={2}>{t("waitlist.title")}</Heading>
          {waitlist.map((e) => (
            <Card key={e.id}>
              <Badge
                label={t(`waitlist.status.${e.status}` as MessageKey)}
                tone={e.status === "OFFERED" ? "warning" : e.status === "BOOKED" ? "success" : "neutral"}
              />
              <Heading level={3}>
                {e.slot.darshanType.name} · {e.slot.temple.name}
              </Heading>
              <Body>{slotWhen(e.slot)}</Body>
              <Small>
                {e.pax === 1 ? t("bookings.person") : t("bookings.people", { count: e.pax })}
                {e.position !== null ? ` · ${t("waitlist.position", { n: e.position })}` : ""}
              </Small>
              {e.offer && (
                <>
                  <Body style={{ fontWeight: "600" }}>
                    {t("waitlist.offerUntil", { time: formatClock(e.offer.expiresAt, locale) })}
                  </Body>
                  <Button
                    label={t("waitlist.finish")}
                    onPress={() =>
                      router.push({
                        pathname: "/book",
                        params: { slot: e.slot.slotId, hold: e.offer!.holdId },
                      })
                    }
                  />
                </>
              )}
              {(e.status === "WAITING" || e.status === "OFFERED") && (
                <Button
                  kind="secondary"
                  label={t("waitlist.leave")}
                  accessibilityLabel={t("waitlist.leaveFor", {
                    what: `${e.slot.darshanType.name}, ${slotWhen(e.slot)}`,
                  })}
                  onPress={() => void leave(e.id)}
                />
              )}
            </Card>
          ))}
        </View>
      )}

      {!items && <Skeleton kind="rows" label={t("bookings.loading")} />}
      {items?.length === 0 && (
        <Card>
          <Body>{t("bookings.empty")}</Body>
          <Button kind="secondary" label={t("bookings.findTemple")} onPress={() => router.navigate("/")} />
        </Card>
      )}
      {items?.map((b) => {
        const starts =
          b.status === "CONFIRMED" && when === "upcoming" ? untilText(t, b.slot.startsAt, now) : null;
        return (
          <Pressable
            key={b.ref}
            accessibilityRole="link"
            accessibilityLabel={`${b.slot.darshanType.name} · ${b.slot.temple.name}`}
            onPress={() => router.push({ pathname: "/bookings/[ref]", params: { ref: b.ref } })}
            style={[
              {
                flexDirection: "row",
                gap: space.md,
                backgroundColor: c.surface,
                borderRadius: radius.lg,
                padding: space.md,
              },
              cardShadow,
            ]}
          >
            <DateBlock localDate={b.slot.localDate} locale={locale} />
            <View
              style={{
                flex: 1,
                gap: 4,
                borderLeftWidth: 2,
                borderStyle: "dashed",
                borderColor: c.border,
                paddingLeft: space.md,
              }}
            >
              <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap", alignItems: "center" }}>
                <Badge
                  label={t(`bookings.status.${b.status}` as MessageKey)}
                  tone={b.status === "CONFIRMED" ? "success" : "neutral"}
                />
                {b.slot.temple.bookingMode === "DEMO" && (
                  <Badge label={t("search.demoBadge")} tone="warning" />
                )}
              </View>
              {dayPhase(b, now) && (
                <Text style={{ color: c.primary, fontWeight: "700", fontSize: 16 }}>
                  {t("dayMode.title")} →
                </Text>
              )}
              {starts && (
                <Text style={{ color: c.primary, fontWeight: "700", fontSize: 14 }}>
                  {t("bookings.startsIn", { time: starts })}
                </Text>
              )}
              <Heading level={3}>
                {b.slot.darshanType.name} · {b.slot.temple.name}
              </Heading>
              <Body>{slotWhen(b.slot)}</Body>
              <Small>
                {b.pax === 1 ? t("bookings.person") : t("bookings.people", { count: b.pax })} · {b.ref}
              </Small>
            </View>
          </Pressable>
        );
      })}
    </Screen>
  );
}
