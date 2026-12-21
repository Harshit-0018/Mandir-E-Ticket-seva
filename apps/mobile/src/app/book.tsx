import type { AgeBand, Hold, PublicSlot, WaitlistEntry } from "@mds/contracts";
import { formatRupees, type MessageKey } from "@mds/i18n";
import * as WebBrowser from "expo-web-browser";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Check, FamilyPicker, useFamily } from "@/components/family";
import {
  Body,
  Button,
  Card,
  Choices,
  Field,
  Heading,
  Hero,
  Loading,
  Notice,
  Screen,
  Small,
  StepBar,
  Stepper,
} from "@/components/ui";
import { formatDate, formatTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cachePass } from "@/lib/passes";
import { api, problemCode, problemText, useSession } from "@/lib/session";
import { radius, space, useColors } from "@/lib/theme";

type Person = { displayName: string; ageBand: AgeBand };
const AGES: AgeBand[] = ["ADULT", "SENIOR", "CHILD"];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** Hold → attendees → confirm; for a full slot, the waitlist; from a waitlist offer, the held places. */
export default function BookScreen() {
  const c = useColors();
  const { slot: slotId, hold: offeredHoldId } = useLocalSearchParams<{ slot: string; hold?: string }>();
  const { t, locale } = useI18n();
  const { session } = useSession();
  const [slot, setSlot] = useState<PublicSlot | null>(null);
  const [slotError, setSlotError] = useState(false);
  const [pax, setPax] = useState(1);
  const [hold, setHold] = useState<Hold | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [left, setLeft] = useState(0);
  const [people, setPeople] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [waiting, setWaiting] = useState<WaitlistEntry | null>(null);
  const family = useFamily(hold !== null);
  const [review, setReview] = useState(false);
  const [saveNew, setSaveNew] = useState(false);
  const isPicked = (name: string) =>
    people.some((p) => p.displayName.trim().toLowerCase() === name.trim().toLowerCase());
  function toggleFamily(f: { displayName: string; ageBand: AgeBand }) {
    setPeople((xs) => {
      const at = xs.findIndex((x) => x.displayName.trim().toLowerCase() === f.displayName.toLowerCase());
      if (at >= 0) return xs.map((x, i) => (i === at ? { displayName: "", ageBand: "ADULT" } : x));
      const empty = xs.findIndex((x) => !x.displayName.trim());
      return empty < 0
        ? xs
        : xs.map((x, i) => (i === empty ? { displayName: f.displayName, ageBand: f.ageBand } : x));
    });
  }
  const [offerGone, setOfferGone] = useState(false);
  const holdKey = useRef<string | null>(null);
  const confirmKey = useRef<string | null>(null);

  const adopt = useCallback((h: Hold) => {
    setReview(false);
    setHold(h);
    setDeadline(Date.now() + h.expiresInSeconds * 1000);
    setLeft(h.expiresInSeconds);
    setPeople((prev) =>
      Array.from({ length: h.pax }, (_, i) => prev[i] ?? { displayName: "", ageBand: "ADULT" }),
    );
  }, []);

  useEffect(() => {
    api
      .GET("/v1/catalog/slots/{slotId}", { params: { path: { slotId }, query: { locale } } })
      .then(({ data }) => {
        if (!data) return setSlotError(true);
        setSlot(data);
        setFull(data.state === "FULL");
      })
      .catch(() => setSlotError(true));
  }, [slotId, locale]);

  useEffect(() => {
    if (session.status !== "signed-in" || !offeredHoldId) return;
    api
      .GET("/v1/holds/{holdId}", { params: { path: { holdId: offeredHoldId } } })
      .then(({ data }) => {
        if (data?.status === "ACTIVE" && data.expiresInSeconds > 0 && data.slot.slotId === slotId)
          adopt(data);
        else setOfferGone(true);
      })
      .catch(() => setOfferGone(true));
  }, [session.status, offeredHoldId, slotId, adopt]);

  useEffect(() => {
    if (session.status !== "signed-in" || !full) return;
    void api.GET("/v1/me/waitlist").then(({ data }) => {
      const open = data?.items.find(
        (e) => e.slot.slotId === slotId && (e.status === "WAITING" || e.status === "OFFERED"),
      );
      if (open) setWaiting(open);
    });
  }, [session.status, full, slotId]);

  useEffect(() => {
    if (!deadline) return;
    const tick = () => setLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  async function takeHold() {
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      holdKey.current ??= newKey();
      const { data, error: err } = await api.POST("/v1/holds", {
        params: { header: { "Idempotency-Key": holdKey.current } },
        body: { slotId: slot.slotId, pax },
      });
      holdKey.current = null;
      if (data) {
        confirmKey.current = null;
        adopt(data);
      } else if (problemCode(err) === "SLOT_FULL") setFull(true);
      else setError(problemText(err, t("web.apiUnavailable")));
    } catch {
      setError(t("web.apiUnavailable")); // the same key is reused on retry: safe
    } finally {
      setBusy(false);
    }
  }

  async function joinWaitlist() {
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      const { data, error: err } = await api.POST("/v1/waitlist", { body: { slotId: slot.slotId, pax } });
      if (data) setWaiting(data);
      else if (problemCode(err) === "SLOT_HAS_PLACES") setFull(false);
      else setError(problemText(err, t("web.apiUnavailable")));
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  const price = slot?.darshanType.pricePaise ?? 0;
  const [payEnabled, setPayEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    if (price <= 0) return;
    void api
      .GET("/v1/payments/options")
      .then(({ data }) => setPayEnabled(Boolean(data?.enabled)))
      .catch(() => setPayEnabled(false));
  }, [price]);

  async function afterBooked(ref: string) {
    await cachePass(ref).catch(() => undefined);
    if (saveNew) {
      const known = new Set(family.items.map((f) => f.displayName.trim().toLowerCase()));
      const fresh = people.filter((p) => !known.has(p.displayName.trim().toLowerCase()));
      for (const p of fresh.slice(0, Math.max(0, family.max - family.items.length))) {
        await api
          .POST("/v1/me/attendees", { body: { displayName: p.displayName.trim(), ageBand: p.ageBand } })
          .catch(() => undefined);
      }
    }
    router.replace({ pathname: "/bookings/[ref]", params: { ref, new: "1" } });
  }

  /**
   * Paid darshan (ADR-047): Razorpay Checkout opens in the phone's browser on our payment page; after paying,
   * the server verifies Razorpay's signature, makes the booking and sends the browser back to the app.
   */
  async function pay() {
    if (!hold) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data: order, error: err } = await api.POST("/v1/payments/orders", {
        body: {
          holdId: hold.id,
          attendees: people.map((p) => ({ displayName: p.displayName.trim(), ageBand: p.ageBand })),
        },
      });
      if (!order) {
        if (problemCode(err) === "HOLD_EXPIRED") setLeft(0);
        setError(problemText(err, t("web.apiUnavailable")));
        return;
      }
      setDeadline(new Date(order.holdExpiresAt).getTime());
      const res = await WebBrowser.openAuthSessionAsync(order.appCheckoutUrl, "mandirdarshan://payment");
      if (res.type !== "success") {
        setNotice(t("app.paymentCancelled"));
        return;
      }
      const q = new URLSearchParams(res.url.split("?")[1] ?? "");
      const ref = q.get("ref");
      if (q.get("status") === "paid" && ref) return afterBooked(ref);
      if (q.get("status") === "refund") setError(t("book.paymentRefund"));
      else if (q.get("status") === "cancelled") setNotice(t("app.paymentCancelled"));
      else setError(t("book.paymentFailed"));
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!hold) return;
    if (hold.amountPaise > 0) return pay();
    setBusy(true);
    setError(null);
    try {
      confirmKey.current ??= newKey();
      const { data, error: err } = await api.POST("/v1/bookings", {
        params: { header: { "Idempotency-Key": confirmKey.current } },
        body: {
          holdId: hold.id,
          attendees: people.map((p) => ({ displayName: p.displayName.trim(), ageBand: p.ageBand })),
        },
      });
      if (data) return afterBooked(data.ref);
      if (problemCode(err) !== "VALIDATION_FAILED") confirmKey.current = null;
      if (problemCode(err) === "HOLD_EXPIRED") setLeft(0);
      setError(problemText(err, t("web.apiUnavailable")));
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  if (slotError)
    return (
      <Screen>
        <Notice tone="error">{t("book.slotGone")}</Notice>
      </Screen>
    );
  if (!slot || session.status === "loading") return <Loading label={t("bookings.loading")} />;

  const when = t("book.when", {
    date: formatDate(slot.localDate, locale),
    start: formatTime(slot.localStart),
    end: formatTime(slot.localEnd === "24:00" ? "00:00" : slot.localEnd),
  });
  const maxPax = slot.darshanType.maxGroupSize;
  const stepLabels: [string, string, string] = [
    t("book.step.people"),
    t("book.step.names"),
    t("book.step.pass"),
  ];
  const expired = hold !== null && left === 0;

  return (
    <Screen testID="book-screen">
      {!waiting && !full && <StepBar current={hold && !expired ? 2 : 1} labels={stepLabels} />}
      {slot.temple.bookingMode === "DEMO" && <Notice>{t("book.demoNotice")}</Notice>}
      <Hero title={slot.darshanType.name} subtitle={`${slot.temple.name} · ${when}`}>
        <Small style={{ color: c.textMuted }}>
          {t("avail.duration", { minutes: slot.darshanType.durationMinutes })}
          {price > 0 ? ` · ${t("book.priceEach", { amount: formatRupees(price, locale) })}` : ""}
        </Small>
      </Hero>

      {session.status === "signed-out" ? (
        <Card>
          <Body>{t("book.signInFirst")}</Body>
          <Button label={t("account.signIn")} onPress={() => router.push("/sign-in")} />
        </Card>
      ) : (
        <>
          {error && <Notice tone="error">{error}</Notice>}
          {notice && <Notice>{notice}</Notice>}
          {offerGone && !hold && <Notice>{t("waitlist.offerGone")}</Notice>}
          {!hold && waiting ? (
            <Card>
              <Heading level={2}>{t("waitlist.joinedTitle")}</Heading>
              <Body>
                {waiting.position !== null
                  ? t("waitlist.position", { n: waiting.position })
                  : t("waitlist.offeredCheckBookings")}
              </Body>
              <Small>{t("waitlist.howItWorks")}</Small>
              <Button
                kind="secondary"
                label={t("waitlist.seeMine")}
                onPress={() => router.navigate("/bookings")}
              />
            </Card>
          ) : !hold && full ? (
            <Card>
              <Heading level={2}>{t("waitlist.fullTitle")}</Heading>
              <Small>{t("waitlist.howItWorks")}</Small>
              <Stepper
                label={t("book.people")}
                value={pax}
                max={maxPax}
                onChange={setPax}
                fewerLabel={t("book.fewer")}
                moreLabel={t("book.more")}
              />
              <Button
                label={busy ? t("waitlist.joining") : t("waitlist.join")}
                busy={busy}
                onPress={() => void joinWaitlist()}
              />
            </Card>
          ) : !hold ? (
            <Card>
              <Stepper
                label={t("book.people")}
                value={pax}
                max={maxPax}
                onChange={setPax}
                fewerLabel={t("book.fewer")}
                moreLabel={t("book.more")}
              />
              <Small>{t("book.peopleHelp", { count: slot.darshanType.maxGroupSize })}</Small>
              <Button
                label={busy ? t("book.holding") : t("book.hold")}
                busy={busy}
                onPress={() => void takeHold()}
              />
            </Card>
          ) : expired ? (
            <Card>
              <Notice>{t("book.expired")}</Notice>
              <Button
                label={t("book.tryAgain")}
                disabled={busy}
                onPress={() => {
                  setHold(null);
                  setDeadline(0);
                  void takeHold();
                }}
              />
            </Card>
          ) : (
            <Card>
              <View
                accessibilityRole="timer"
                style={{ gap: 6, backgroundColor: c.accentSoft, borderRadius: radius.md, padding: space.md }}
              >
                <Heading level={3}>{t("book.heldFor", { time: mmss(left) })}</Heading>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface, overflow: "hidden" }}>
                  <View
                    style={{
                      height: 6,
                      width: `${Math.min(100, Math.max(0, (left / 600) * 100))}%`,
                      backgroundColor: c.primary,
                    }}
                  />
                </View>
                <Small>{t("book.heldHelp")}</Small>
              </View>
              {review ? (
                <>
                  <Heading level={2}>{t("visit.review")}</Heading>
                  <Small>
                    {slot.temple.name} · {when}
                  </Small>
                  {people.map((p, i) => (
                    <View
                      key={i}
                      style={{
                        paddingVertical: space.sm,
                        borderBottomWidth: 1,
                        borderColor: c.border,
                        gap: space.xs,
                      }}
                    >
                      <Small>
                        {t("book.attendee", { n: i + 1 })} · {t(`book.age.${p.ageBand}` as MessageKey)}
                      </Small>
                      <Body style={{ fontWeight: "600" }}>{p.displayName.trim()}</Body>
                    </View>
                  ))}
                  {hold.amountPaise === 0 && (
                    <Heading level={3}>{t("book.total", { amount: t("tbook.free") })}</Heading>
                  )}
                  <Button
                    label={t("visit.edit")}
                    kind="secondary"
                    disabled={busy}
                    onPress={() => setReview(false)}
                  />
                </>
              ) : (
                <>
                  <Heading level={3}>{t("book.attendees")}</Heading>
                  <Small>{t("book.attendeesHelp")}</Small>
                  <FamilyPicker
                    items={family.items}
                    picked={isPicked}
                    room={people.some((p) => !p.displayName.trim())}
                    onToggle={toggleFamily}
                  />
                  {people.map((p, i) => (
                    <View key={i} style={{ gap: space.sm, paddingVertical: space.sm }}>
                      <Field
                        label={`${t("book.attendee", { n: i + 1 })}: ${t("book.name")}`}
                        value={p.displayName}
                        maxLength={80}
                        autoComplete={i === 0 ? "name" : "off"}
                        onChangeText={(v) =>
                          setPeople((xs) => xs.map((x, j) => (j === i ? { ...x, displayName: v } : x)))
                        }
                      />
                      <Choices
                        label={`${t("book.attendee", { n: i + 1 })}: ${t("book.ageBand")}`}
                        options={AGES}
                        value={p.ageBand}
                        onChange={(v) =>
                          setPeople((xs) => xs.map((x, j) => (j === i ? { ...x, ageBand: v } : x)))
                        }
                        render={(a) => t(`book.age.${a}` as MessageKey)}
                      />
                    </View>
                  ))}
                  {family.loaded && <Check label={t("book.saveNew")} value={saveNew} onChange={setSaveNew} />}
                </>
              )}
              {hold.amountPaise > 0 && (
                <View
                  style={{
                    gap: 4,
                    borderWidth: 2,
                    borderStyle: "dashed",
                    borderColor: c.border,
                    borderRadius: radius.md,
                    padding: space.md,
                  }}
                >
                  <Heading level={3}>
                    {t("book.total", { amount: formatRupees(hold.amountPaise, locale) })}
                  </Heading>
                  <Small>{t("book.testPayment")}</Small>
                  <Small>{t("app.payInBrowser")}</Small>
                </View>
              )}
              {hold.amountPaise > 0 && payEnabled === false && (
                <Notice tone="info">{t("book.paymentsOff")}</Notice>
              )}
              <Button
                label={
                  !review
                    ? t("visit.review")
                    : hold.amountPaise > 0
                      ? t("book.pay", { amount: formatRupees(hold.amountPaise, locale) })
                      : t("book.confirm")
                }
                busy={busy}
                disabled={
                  people.some((p) => !p.displayName.trim()) || (hold.amountPaise > 0 && payEnabled !== true)
                }
                onPress={() => (review ? void confirm() : setReview(true))}
              />
              <Button
                kind="secondary"
                label={t("book.release")}
                disabled={busy}
                onPress={() => {
                  void api
                    .DELETE("/v1/holds/{holdId}", { params: { path: { holdId: hold.id } } })
                    .catch(() => undefined);
                  router.back();
                }}
              />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
