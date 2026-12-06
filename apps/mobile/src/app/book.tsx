import type { AgeBand, Hold, PublicSlot, WaitlistEntry } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Check, FamilyPicker, useFamily } from "@/components/family";
import { Body, Button, Card, Choices, Field, Heading, Loading, Notice, Screen, Small } from "@/components/ui";
import { formatDate, formatTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cachePass } from "@/lib/passes";
import { api, problemCode, problemText, useSession } from "@/lib/session";
import { space } from "@/lib/theme";

type Person = { displayName: string; ageBand: AgeBand };
const AGES: AgeBand[] = ["ADULT", "SENIOR", "CHILD"];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** Hold → attendees → confirm; for a full slot, the waitlist; from a waitlist offer, the held places. */
export default function BookScreen() {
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
  const [error, setError] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [waiting, setWaiting] = useState<WaitlistEntry | null>(null);
  const family = useFamily(hold !== null);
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

  async function confirm() {
    if (!hold) return;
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
      if (data) {
        await cachePass(data.ref).catch(() => undefined);
        if (saveNew) {
          const known = new Set(family.items.map((f) => f.displayName.trim().toLowerCase()));
          const fresh = people.filter((p) => !known.has(p.displayName.trim().toLowerCase()));
          for (const p of fresh.slice(0, Math.max(0, family.max - family.items.length))) {
            await api
              .POST("/v1/me/attendees", { body: { displayName: p.displayName.trim(), ageBand: p.ageBand } })
              .catch(() => undefined);
          }
        }
        router.replace({ pathname: "/bookings/[ref]", params: { ref: data.ref, new: "1" } });
        return;
      }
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
  const groupSizes = Array.from({ length: slot.darshanType.maxGroupSize }, (_, i) => i + 1);
  const expired = hold !== null && left === 0;

  return (
    <Screen testID="book-screen">
      {slot.temple.bookingMode === "DEMO" && <Notice>{t("book.demoNotice")}</Notice>}
      <Card>
        <Small>{slot.temple.name}</Small>
        <Heading level={2}>{slot.darshanType.name}</Heading>
        <Body>{when}</Body>
        <Small>{t("avail.duration", { minutes: slot.darshanType.durationMinutes })}</Small>
      </Card>

      {session.status === "signed-out" ? (
        <Card>
          <Body>{t("book.signInFirst")}</Body>
          <Button label={t("account.signIn")} onPress={() => router.push("/sign-in")} />
        </Card>
      ) : (
        <>
          {error && <Notice tone="error">{error}</Notice>}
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
              <Choices label={t("book.people")} options={groupSizes} value={pax} onChange={setPax} />
              <Button
                label={busy ? t("waitlist.joining") : t("waitlist.join")}
                busy={busy}
                onPress={() => void joinWaitlist()}
              />
            </Card>
          ) : !hold ? (
            <Card>
              <Choices label={t("book.people")} options={groupSizes} value={pax} onChange={setPax} />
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
              <View accessibilityRole="timer" style={{ gap: 2 }}>
                <Body style={{ fontWeight: "700" }}>{t("book.heldFor", { time: mmss(left) })}</Body>
                <Small>{t("book.heldHelp")}</Small>
              </View>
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
              <Button
                label={t("book.confirm")}
                busy={busy}
                disabled={people.some((p) => !p.displayName.trim())}
                onPress={() => void confirm()}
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
