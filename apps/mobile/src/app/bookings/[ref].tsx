import { showDemoQueue } from "@mds/contracts";
import { DemoLine } from "@/components/demo-line";
import type { Booking, BookingPass } from "@mds/contracts";
import { formatRupees, type MessageKey } from "@mds/i18n";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, Share, View } from "react-native";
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
import { api, problemText } from "@/lib/session";
import { space, useColors } from "@/lib/theme";

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export default function BookingScreen() {
  const c = useColors();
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
    // Show what is saved on the phone at once, then refresh from the server.
    const saved = await savedPass(ref);
    if (saved) {
      setBooking(saved.booking);
      setPass(saved.pass);
    }
    try {
      const fresh = await cachePass(ref);
      if (!fresh) return setMissing(!saved);
      setBooking(fresh.booking);
      setPass(fresh.pass);
      setOffline(false);
      void syncReminders([fresh.booking], t).catch(() => undefined);
    } catch {
      setOffline(true);
      if (!saved) setMissing(true);
    }
  }, [ref, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancel() {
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

  if (missing)
    return (
      <Screen>
        <Notice tone="error">{t("bookings.notFound")}</Notice>
      </Screen>
    );
  if (!booking) return <Loading label={t("pass.loading")} />;
  const s = booking.slot;
  const confirmed = booking.status === "CONFIRMED";

  return (
    <Screen testID="booking-screen">
      {isNew === "1" && confirmed && (
        <StepBar current={3} labels={[t("book.step.people"), t("book.step.names"), t("book.step.pass")]} />
      )}
      {isNew === "1" && !notice && <Notice>{t("bookings.confirmedNotice")}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      {offline && <Notice>{t("app.offlinePass")}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Heading>{t("bookings.detailTitle", { ref: booking.ref })}</Heading>
      <Hero
        title={s.darshanType.name}
        subtitle={`${s.temple.name} · ${t("book.when", {
          date: formatDate(s.localDate, locale),
          start: formatTime(s.localStart),
          end: formatTime(s.localEnd === "24:00" ? "00:00" : s.localEnd),
        })}`}
      >
        {confirmed && untilText(t, s.startsAt, Date.now()) && (
          <Text style={{ color: c.text, fontWeight: "700", fontSize: 15 }}>
            {t("bookings.startsIn", { time: untilText(t, s.startsAt, Date.now()) ?? "" })}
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

      {showDemoQueue(booking) && <DemoLine key={booking.ref} id={booking.ref} pax={booking.pax} />}
      {confirmed && pass && (
        <Card style={{ alignItems: "center" }}>
          <Heading level={2}>{t("pass.title")}</Heading>
          {pass.demo && <Notice>{t("pass.demo")}</Notice>}
          <QrCode value={pass.token} label={t("pass.qrLabel", { ref: booking.ref })} />
          <Body style={{ fontSize: 22, fontWeight: "700", letterSpacing: 2 }}>{booking.ref}</Body>
          <Small>
            {t("pass.validity", {
              from: formatDateTime(pass.validFrom, locale),
              until: formatDateTime(pass.validUntil, locale),
            })}
          </Small>
          <Small>{t("pass.fallback")}</Small>
          <Small>{t("pass.brightness")}</Small>
          {booking.admitted > 0 && (
            <Body>{t("pass.entered", { admitted: booking.admitted, pax: booking.pax })}</Body>
          )}
        </Card>
      )}
      {confirmed && !pass && <Notice>{t("pass.unavailable")}</Notice>}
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
                disabled={offline}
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
    </Screen>
  );
}
