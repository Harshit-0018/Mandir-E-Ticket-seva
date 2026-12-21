import type { Booking, Festival, WaitlistEntry } from "@mds/contracts";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState, Linking, Pressable, Switch, View } from "react-native";
import { festivalFeed } from "@/components/alert-refresh";
import { FestivalLine, useDiscovery } from "@/components/discovery";
import { CalendarIcon, ClockIcon, TicketIcon } from "@/components/icons";
import { NotificationsCard } from "@/components/notifications-card";
import { Badge, Body, Button, Card, Heading, Notice, Screen, Skeleton, Small, Text } from "@/components/ui";
import { eligible, offered, leads, preferences, linkedFestivals, type Preferences } from "@/lib/alert-plan";
import { formatDateTime, formatClock } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import {
  permissionGranted,
  readPreferences,
  remindersOn,
  remindersSupported,
  saveAlerts,
  scheduledIds,
  reminderRevision,
} from "@/lib/reminders";
import { api, useSession } from "@/lib/session";
import { useVisitTime } from "@/lib/use-visit-time";
import { space, radius, useColors } from "@/lib/theme";

type Feed = { version: number; bookings?: Booking[]; offers?: WaitlistEntry[]; events?: Festival[] };
export default function Alerts() {
  const { session } = useSession(),
    { t, locale } = useI18n(),
    c = useColors();
  const { saved, ready } = useDiscovery();
  const [data, setData] = useState<Feed>();
  const [reload, setReload] = useState(0);
  const now = useVisitTime();
  useFocusEffect(
    useCallback(() => {
      if (session.status !== "signed-in" || !ready) return;
      let seq = 0;
      async function load() {
        const n = ++seq,
          version = reminderRevision();
        const [bookings, offers, events] = await Promise.all([
          api
            .GET("/v1/me/bookings", { params: { query: { when: "upcoming" } } })
            .then((r) => r.data?.items)
            .catch(() => undefined),
          api
            .GET("/v1/me/waitlist")
            .then((r) => r.data?.items)
            .catch(() => undefined),
          festivalFeed(locale, saved).catch(() => undefined),
        ]);
        if (n === seq) setData({ bookings, offers, events, version });
      }
      setData(undefined);
      void load();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
      });
      return () => {
        seq++;
        sub.remove();
      };
    }, [session, locale, ready, saved, reload]),
  );
  if (session.status === "signed-out")
    return (
      <Screen>
        <Notice>{t("account.signInToSee")}</Notice>
        <Button label={t("account.signIn")} onPress={() => router.push("/sign-in")} />
      </Screen>
    );
  const visits =
    data?.bookings
      ?.filter((b) => eligible(b, now))
      .sort((a, b) => Date.parse(a.slot.startsAt) - Date.parse(b.slot.startsAt)) ?? [];
  const offers = data?.offers?.filter((w) => offered(w, now)) ?? [];
  const events = linkedFestivals(data?.events ?? [], saved, now);
  const failed = data && (!data.bookings || !data.offers || !data.events);
  return (
    <Screen testID="alerts-screen" onRefresh={() => setReload((x) => x + 1)} refreshing={!data}>
      <View style={{ gap: space.lg, width: "100%", maxWidth: 680, alignSelf: "center" }}>
        <View
          style={{ backgroundColor: c.primary, borderRadius: radius.lg, padding: space.lg, gap: space.sm }}
        >
          <CalendarIcon color={c.onPrimary} size={28} />
          <Heading level={1} style={{ color: c.onPrimary }}>
            {t("alerts.agenda")}
          </Heading>
          <Text style={{ color: c.onPrimary, fontSize: 15, lineHeight: 22 }}>{t("alerts.intro")}</Text>
        </View>
        {!data ? (
          <Skeleton label={t("common.loading")} />
        ) : (
          <>
            {failed && (
              <>
                <Notice tone="error">{t("web.apiUnavailable")}</Notice>
                <Button kind="secondary" label={t("common.retry")} onPress={() => setReload((x) => x + 1)} />
              </>
            )}
            {offers.map((w) => (
              <Card key={w.id} style={{ backgroundColor: c.accentSoft }}>
                <Heading level={2}>{w.slot.temple.name}</Heading>
                {w.slot.temple.bookingMode === "DEMO" && (
                  <Badge label={t("search.demoBadge")} tone="warning" />
                )}
                <Body>{t("waitlist.offerUntil", { time: formatClock(w.offer!.expiresAt, locale) })}</Body>
                <Button label={t("bookings.title")} onPress={() => router.navigate("/bookings")} />
              </Card>
            ))}
            {visits.map((b) => (
              <Pressable
                key={b.ref}
                accessibilityRole="link"
                onPress={() => router.push({ pathname: "/bookings/[ref]", params: { ref: b.ref } })}
              >
                <Card style={{ gap: space.sm }}>
                  <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
                    <TicketIcon color={c.primary} />
                    <View style={{ flex: 1 }}>
                      <Small>{formatDateTime(b.slot.startsAt, locale)} IST</Small>
                    </View>
                    <Text aria-hidden style={{ fontSize: 22, color: c.primary }}>
                      ›
                    </Text>
                  </View>
                  <Heading level={2}>{b.slot.temple.name}</Heading>
                  <Body>
                    {b.slot.darshanType.name} · {t("trip.queue.pax")} {b.pax}
                  </Body>
                  {b.slot.temple.bookingMode === "DEMO" && (
                    <Badge label={t("search.demoBadge")} tone="warning" />
                  )}
                </Card>
              </Pressable>
            ))}
            {!failed && !offers.length && !visits.length && !events.length && (
              <Card>
                <Body>{t("alerts.empty")}</Body>
                <Button
                  kind="secondary"
                  label={t("bookings.findTemple")}
                  onPress={() => router.navigate("/")}
                />
              </Card>
            )}
            {remindersSupported() && <Settings data={data} />}
            {events.length > 0 && (
              <Card>
                <Heading level={2}>{t("festivals.upcomingTitle")}</Heading>
                {events.slice(0, 5).map((event) => (
                  <Pressable
                    accessibilityRole="link"
                    key={event.id}
                    onPress={() => router.navigate("/festivals")}
                    style={{
                      minHeight: 56,
                      borderTopWidth: 1,
                      borderColor: c.border,
                      gap: space.xs,
                      paddingVertical: space.sm,
                    }}
                  >
                    <Body style={{ fontWeight: "600" }}>
                      {event.temples
                        .filter((x) => saved.includes(x.slug))
                        .map((x) => x.name)
                        .join(" · ")}
                    </Body>
                    <FestivalLine event={event} />
                  </Pressable>
                ))}
                <Button
                  kind="secondary"
                  label={t("web.navFestivals")}
                  onPress={() => router.navigate("/festivals")}
                />
              </Card>
            )}
            <NotificationsCard />
          </>
        )}
      </View>
    </Screen>
  );
}

function Settings({ data }: { data: Feed }) {
  const { t } = useI18n(),
    c = useColors();
  const [prefs, setPrefs] = useState<Preferences>(preferences);
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const [status, setStatus] = useState<"error" | "saved" | null>(null);
  const [count, setCount] = useState(0);
  const [retry, setRetry] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      void Promise.all([readPreferences(), remindersOn(), permissionGranted(), scheduledIds()])
        .then(([p, enabled, allowed, ids]) => {
          if (!current) return;
          setPrefs(p);
          setOn(enabled && allowed);
          setCount(ids.length);
          setReady(true);
        })
        .catch(() => {
          if (current) setStatus("error");
        });
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active")
          void permissionGranted()
            .then((granted) => {
              if (!current) return;
              if (granted) setDenied(false);
              else setOn(false);
            })
            .catch(() => undefined);
      });
      return () => {
        current = false;
        sub.remove();
      };
    }, [retry]),
  );
  async function save() {
    setBusy(true);
    setStatus(null);
    try {
      if (on && (!data.bookings || (prefs.festivals && !data.events))) throw Error("incomplete");
      if (!(await saveAlerts(on, prefs, data.bookings ?? [], data.events ?? [], t, data.version))) {
        setDenied(true);
        return;
      }
      setDenied(false);
      setCount((await scheduledIds()).length);
      setStatus("saved");
    } catch {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }
  function row(label: string, value: boolean, change: (next: boolean) => void) {
    return (
      <View
        key={label}
        style={{
          minHeight: 52,
          flexDirection: "row",
          alignItems: "center",
          gap: space.md,
          borderTopWidth: 1,
          borderColor: c.border,
        }}
      >
        <Body style={{ flex: 1 }}>{label}</Body>
        <Switch
          disabled={busy}
          accessibilityLabel={label}
          value={value}
          onValueChange={(next) => {
            setStatus(null);
            change(next);
          }}
          style={{ minHeight: 48, minWidth: 48 }}
          trackColor={{ true: c.primary, false: c.border }}
          thumbColor={c.surface}
        />
      </View>
    );
  }
  if (!ready)
    return status === "error" ? (
      <Button label={t("common.retry")} onPress={() => setRetry((x) => x + 1)} />
    ) : (
      <Skeleton label={t("common.loading")} />
    );
  return (
    <Card testID="reminders-card">
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <ClockIcon color={c.primary} size={22} />
        <View style={{ flex: 1 }}>
          <Heading level={2}>{t("account.reminders")}</Heading>
        </View>
      </View>
      <Small>{t("alerts.count", { count })}</Small>
      {row(t("alerts.phone"), on, setOn)}
      {on && (
        <>
          <Small>{t("alerts.before")}</Small>
          {leads.map((l) =>
            row(
              t(l.key === "1d" ? "alerts.day" : l.key === "2h" ? "alerts.two" : "alerts.thirty"),
              prefs.times.includes(l.key),
              (next) =>
                setPrefs({
                  ...prefs,
                  times: next ? [...prefs.times, l.key] : prefs.times.filter((k) => k !== l.key),
                }),
            ),
          )}
          {row(t("alerts.private"), prefs.private, (v) => setPrefs({ ...prefs, private: v }))}
          {row(t("alerts.festivals"), prefs.festivals, (v) => setPrefs({ ...prefs, festivals: v }))}
          <Small>{t("alerts.evening")}</Small>
        </>
      )}
      {denied && (
        <>
          <Notice tone="error">{t("account.remindersDenied")}</Notice>
          <Button
            kind="secondary"
            label={t("alerts.settings")}
            onPress={() => void Linking.openSettings().catch(() => setStatus("error"))}
          />
        </>
      )}
      {status && (
        <Notice tone={status === "error" ? "error" : "info"}>
          {t(status === "error" ? "alerts.error" : "alerts.saved")}
        </Notice>
      )}
      <Button label={t("common.save")} busy={busy} onPress={() => void save()} />
    </Card>
  );
}
