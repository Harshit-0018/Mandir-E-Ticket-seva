import { dayPhase } from "@/lib/darshan-day";
import { useVisitTime } from "@/lib/use-visit-time";
import { DarshanDay } from "@/components/darshan-day";
import type { Booking, BookingPass } from "@mds/contracts";
import { formatRupees, type MessageKey } from "@mds/i18n";
import { useLocalSearchParams, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { AppState, Modal, Linking, Share, View, useWindowDimensions } from "react-native";
import { QrCode } from "@/components/qr";
import {
  Badge,
  Body,
  Button,
  Card,
  Heading,
  Hero,
  Loading,
  Notice,
  Screen,
  Small,
  StepBar,
  Text,
  untilText,
} from "@/components/ui";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cachePass, forgetPass, savedPass } from "@/lib/passes";
import { clearReminders, syncReminders } from "@/lib/reminders";
import { api, problemText, useSession } from "@/lib/session";
import { space, useColors } from "@/lib/theme";

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export default function BookingScreen() {
  const c = useColors();
  const now = useVisitTime();
  const { session } = useSession();
  const { width } = useWindowDimensions();
  const generation = useRef(0);
  const [expanded, setExpanded] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { ref, new: isNew } = useLocalSearchParams<{ ref: string; new?: string }>();
  const { t, locale } = useI18n();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [pass, setPass] = useState<BookingPass | null>(null);
  const [offline, setOffline] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session.status !== "signed-in") return;
    const n = ++generation.current;
    setRefreshing(true);
    const saved = await savedPass(ref).catch(() => null);
    if (n !== generation.current) return;
    if (saved) {
      setBooking(saved.booking);
      setPass(saved.pass);
      setMissing(false);
    }
    try {
      const latest = await cachePass(ref);
      if (n !== generation.current) return;
      if (!latest) {
        void clearReminders(ref).catch(() => undefined);
        setBooking(null);
        setPass(null);
        setMissing(true);
        setFresh(false);
        setOffline(false);
        return;
      }
      setMissing(false);
      setBooking(latest.booking);
      setPass(latest.pass);
      setFresh(true);
      setOffline(false);
      void syncReminders([latest.booking], t).catch(() => undefined);
    } catch {
      if (n !== generation.current) return;
      setOffline(true);
      setFresh(false);
      setMissing(!saved);
    } finally {
      if (n === generation.current) setRefreshing(false);
    }
  }, [ref, t, session.status]);
  useFocusEffect(
    useCallback(() => {
      void load();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
      });
      return () => {
        generation.current++;
        sub.remove();
      };
    }, [load]),
  );

  async function cancel() {
    generation.current++;
    setRefreshing(false);
    setBusy(true);
    setError(null);
    try {
      const { data, error: err } = await api.POST("/v1/bookings/{ref}/cancel", {
        params: { path: { ref }, header: { "Idempotency-Key": newKey() } },
        body: {},
      });
      if (data) {
        setBooking(data);
        setPass(null);
        await forgetPass(ref);
        await clearReminders(ref).catch(() => undefined);
        setNotice(t("bookings.cancelled"));
        setAsking(false);
      } else setError(problemText(err, t("web.apiUnavailable")));
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  /** Sends the booking's details (not the pass) through WhatsApp, or the phone's share sheet without it. */
  async function share(b: Booking) {
    const s = b.slot;
    const lines = [
      t("bookings.shareText", {
        temple: s.temple.name,
        type: s.darshanType.name,
        date: formatDate(s.localDate, locale),
        time: formatTime(s.localStart),
        ref: b.ref,
      }),
      ...(s.temple.bookingMode === "DEMO" ? [t("bookings.shareDemo")] : []),
    ];
    const message = lines.join("\n");
    try {
      await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`);
    } catch {
      await Share.share({ message }).catch(() => undefined);
    }
  }

  if (session.status === "loading") return <Loading label={t("pass.loading")} />;
  if (session.status === "signed-out")
    return (
      <Screen>
        <Notice>{t("bookings.signInToSee")}</Notice>
      </Screen>
    );
  if (missing)
    return (
      <Screen>
        <Notice tone="error">{t(offline ? "common.networkError" : "bookings.notFound")}</Notice>
        {offline && <Button label={t("common.retry")} onPress={() => void load()} />}
      </Screen>
    );
  if (!booking || booking.ref !== ref) return <Loading label={t("pass.loading")} />;
  const s = booking.slot;
  const confirmed = booking.status === "CONFIRMED";

  const day = dayPhase(booking, now);
  const canExpand = confirmed && pass && booking.admitted < booking.pax && now < Date.parse(pass.validUntil);
  const ticket = (
    <>
      {confirmed && pass && (
        <Card style={{ alignItems: "center", gap: space.sm }}>
          <Heading level={2}>{t("pass.title")}</Heading>
          {day && !offline && <Small>{t("dayMode.saved")}</Small>}
          {pass.demo && <Notice>{t("pass.demo")}</Notice>}
          <QrCode
            size={Math.max(120, Math.min(240, width - 80))}
            value={pass.token}
            label={t("pass.qrLabel", { ref: booking.ref })}
          />
          <Body style={{ fontSize: 22, fontWeight: "700", letterSpacing: 2 }}>{booking.ref}</Body>
          <Small>
            {t("pass.validity", {
              from: formatDateTime(pass.validFrom, locale),
              until: formatDateTime(pass.validUntil, locale),
            })}
          </Small>
          {canExpand && (
            <Button kind="secondary" label={t("visit.expand")} onPress={() => setExpanded(true)} />
          )}
          <Small>{t("pass.fallback")}</Small>
          <Small>{t("pass.brightness")}</Small>
          {booking.admitted > 0 && (
            <Body>{t("pass.entered", { admitted: booking.admitted, pax: booking.pax })}</Body>
          )}
        </Card>
      )}
      {confirmed && !pass && <Notice>{t("pass.unavailable")}</Notice>}
    </>
  );
  return (
    <Screen testID="booking-screen" refreshing={refreshing} onRefresh={() => void load()}>
      {expanded && canExpand && pass && (
        <Modal visible onRequestClose={() => setExpanded(false)}>
          <Screen topInset>
            <View style={{ alignSelf: "center", width: "100%", maxWidth: 560, gap: space.lg }}>
              <Button label={t("common.close")} kind="secondary" onPress={() => setExpanded(false)} />
              <Heading level={2}>{t("pass.title")}</Heading>
              <Body>
                {s.temple.name} · {t("trip.queue.pax")} {booking.pax}
              </Body>
              {pass.demo && <Notice>{t("pass.demo")}</Notice>}
              {offline && <Notice>{t("app.offlinePass")}</Notice>}
              <View style={{ alignItems: "center", gap: space.md }}>
                <QrCode
                  size={Math.max(120, Math.min(520, width - 48))}
                  value={pass.token}
                  label={t("pass.qrLabel", { ref: booking.ref })}
                />
                <Heading level={2}>{booking.ref}</Heading>
              </View>
              <Small>
                {t("pass.validity", {
                  from: formatDateTime(pass.validFrom, locale),
                  until: formatDateTime(pass.validUntil, locale),
                })}
              </Small>
              {booking.admitted > 0 && (
                <Body>{t("pass.entered", { admitted: booking.admitted, pax: booking.pax })}</Body>
              )}
            </View>
          </Screen>
        </Modal>
      )}
      <View style={{ gap: space.lg, width: "100%", maxWidth: 680, alignSelf: "center" }}>
        {isNew === "1" && confirmed && (
          <StepBar current={3} labels={[t("book.step.people"), t("book.step.names"), t("book.step.pass")]} />
        )}
        {isNew === "1" && confirmed && !notice && <Notice>{t("bookings.confirmedNotice")}</Notice>}
        {notice && <Notice>{notice}</Notice>}
        {offline && (
          <>
            <Notice>{t(pass ? "app.offlinePass" : "dayMode.reconnect")}</Notice>
            <Button kind="secondary" label={t("common.retry")} onPress={() => void load()} />
          </>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        {day ? (
          <DarshanDay key={booking.ref} booking={booking} now={now} online={fresh && !offline}>
            {ticket}
          </DarshanDay>
        ) : (
          <>
            <Heading>{t("bookings.detailTitle", { ref: booking.ref })}</Heading>
            <Hero
              title={s.darshanType.name}
              subtitle={`${s.temple.name} · ${t("book.when", {
                date: formatDate(s.localDate, locale),
                start: formatTime(s.localStart),
                end: formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd),
              })}`}
            >
              {confirmed && untilText(t, s.startsAt, now) && (
                <Text style={{ color: c.text, fontWeight: "700", fontSize: 15 }}>
                  {t("bookings.startsIn", { time: untilText(t, s.startsAt, now) ?? "" })}
                </Text>
              )}
            </Hero>
            <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
              <Badge
                label={t(`bookings.status.${booking.status}` as MessageKey)}
                tone={confirmed ? "success" : "neutral"}
              />
              {s.temple.bookingMode === "DEMO" && <Badge label={t("search.demoBadge")} tone="warning" />}
            </View>

            {ticket}
            {confirmed && (
              <Button
                kind="secondary"
                label={t("bookings.directions")}
                onPress={() =>
                  void Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.temple.name)}`,
                  )
                }
              />
            )}
          </>
        )}
        {confirmed && (
          <Button kind="secondary" label={t("bookings.share")} onPress={() => void share(booking)} />
        )}

        <Card>
          <Small>{t("bookings.temple")}</Small>
          <Body>{s.temple.name}</Body>
          <Small>{t("bookings.when")}</Small>
          <Body>
            {s.darshanType.name} ·{" "}
            {t("book.when", {
              date: formatDate(s.localDate, locale),
              start: formatTime(s.localStart),
              end: formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd),
            })}
          </Body>
          {booking.amountPaise > 0 && (
            <>
              <Small>{t("bookings.amount")}</Small>
              <Body>
                {booking.status === "CONFIRMED"
                  ? t("bookings.paidTest", { amount: formatRupees(booking.amountPaise, locale) })
                  : t("bookings.refundPending", { amount: formatRupees(booking.amountPaise, locale) })}
              </Body>
            </>
          )}
          <Small>{t("bookings.attendees")}</Small>
          {booking.attendees.map((a, i) => (
            <Body key={i}>
              {a.displayName} ({t(`book.age.${a.ageBand}` as MessageKey)})
            </Body>
          ))}
        </Card>

        {confirmed &&
          (booking.cancellable ? (
            <View style={{ gap: space.sm }}>
              <Small>
                {t("bookings.cancelBefore", { time: formatDateTime(booking.cancelBefore, locale) })}
              </Small>
              {!asking ? (
                <Button
                  kind="danger"
                  label={t("bookings.cancel")}
                  disabled={offline || !fresh || refreshing || busy}
                  onPress={() => setAsking(true)}
                />
              ) : (
                <Card>
                  <Body>{t("bookings.cancelConfirm")}</Body>
                  <Button
                    kind="danger"
                    label={t("bookings.cancelYes")}
                    busy={busy}
                    onPress={() => void cancel()}
                  />
                  <Button kind="secondary" label={t("bookings.cancelNo")} onPress={() => setAsking(false)} />
                </Card>
              )}
            </View>
          ) : (
            <Small>{t("bookings.cannotCancel")}</Small>
          ))}
      </View>
    </Screen>
  );
}
