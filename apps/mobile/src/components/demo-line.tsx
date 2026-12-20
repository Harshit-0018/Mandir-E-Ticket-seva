import { allowQueueAlert, queueAlert, remindersSupported } from "@/lib/reminders";
import { useState, useEffect, useCallback, useRef } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Button, Card, Small, Notice, Text } from "@/components/ui";
import { QrCode } from "@/components/qr";
import { api, useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";
import type { DemoBoard, QueueChange } from "@mds/contracts";
export function DemoLine({ id }: { id: string }) {
  const { t } = useI18n(),
    { session } = useSession(),
    c = useColors();
  const enabled = session.status === "signed-in";
  const [board, setBoard] = useState<DemoBoard | null>(null);
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const [pax, setPax] = useState(1);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const seq = ++generation.current;
    try {
      const { data } = await api.GET("/v1/me/demo-queue/{id}", { params: { path: { id } } });
      if (seq !== generation.current) return;
      if (!data) throw Error();
      setBoard(data);
      setError(false);
    } catch {
      if (seq === generation.current) {
        setBoard(null);
        setError(true);
      }
    }
  }, [id]);
  useEffect(() => {
    if (!enabled) return;
    void load();
    const timer = setInterval(() => void load(), 12000);
    return () => {
      generation.current++;
      clearInterval(timer);
    };
  }, [load, enabled]);
  async function change(body: QueueChange) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const { data } = await api.POST("/v1/me/demo-queue/{id}", {
        params: {
          path: { id },
          header: {
            "Idempotency-Key":
              globalThis.crypto?.randomUUID?.() ??
              Date.now().toString(36) + "-" + Math.random().toString(36).slice(2),
          },
        },
        body,
      });
      await load();
      if (!data) setError(true);
    } catch {
      setBoard(null);
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const mine = board?.mine;
  const live = mine?.state === "WAITING" || mine?.state === "CALLED";
  const called = mine?.state === "CALLED";
  const fmt = (value: string | number) =>
    new Date(value).toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
    }) + " IST";
  const alert = board?.paused
    ? t("trip.queue.paused")
    : called && mine.deadline
      ? t("trip.queue.called") + " " + fmt(mine.deadline)
      : mine?.state === "WAITING" && mine.ahead === 0
        ? t("trip.queue.next")
        : null;
  const [notify, setNotify] = useState(false);
  const last = useRef("");
  useEffect(() => {
    if (!enabled || !notify || !alert || !live || !mine) return;
    const key = mine.ticket + alert;
    if (last.current === key) return;
    last.current = key;
    void queueAlert(t("trip.queue.title"), alert).catch(() => setNotify(false));
  }, [alert, enabled, live, mine, notify, t]);
  const wait = mine?.minutes ? mine.minutes + " " + t("trip.queue.min") : t("trip.queue.unknown");
  return (
    <Card style={{ gap: 12 }}>
      <Small>{t("trip.queue.demo")}</Small>
      <Text style={{ fontSize: 22, fontWeight: "600", color: c.text }}>{t("trip.queue.title")}</Text>
      <Small>{t("trip.queue.intro")}</Small>
      {error && <Notice>{t("trip.queue.error")}</Notice>}
      {!enabled ? (
        <Button label={t("trip.queue.login")} onPress={() => router.push("/sign-in")} />
      ) : !board ? (
        error ? (
          <Button label={t("common.retry")} onPress={() => void load()} />
        ) : null
      ) : (
        <>
          {alert && (
            <View accessibilityLiveRegion="polite">
              <Notice>{alert}</Notice>
            </View>
          )}
          {live ? (
            <>
              <Text style={{ fontSize: 22, color: c.primary }}>
                D-{mine.number} · {t("trip.queue.pax")} {mine.pax}
              </Text>
              {called && !board.paused && (
                <View style={{ alignItems: "center" }}>
                  <QrCode size={180} label={t("trip.queue.scan")} value={"MDS-DEMO:" + mine.ticket} />
                </View>
              )}
              {!called && !board.paused && (
                <>
                  <Small>
                    {t("trip.queue.ahead")} · {mine.ahead}
                  </Small>
                  <Small>
                    {t("trip.queue.estimate")} · {wait}
                  </Small>
                  {mine.minutes !== null && (
                    <Small>
                      {t("trip.queue.return")} ·{" "}
                      {fmt(Date.parse(board.asOf) + Math.max(0, mine.minutes - 5) * 60000)}
                    </Small>
                  )}
                  <Small>{t("trip.queue.basis")}</Small>
                </>
              )}
              <Small>
                {t("trip.queue.updated")} · {fmt(board.asOf)}
              </Small>
              {remindersSupported() && (
                <Button
                  kind="secondary"
                  label={(notify ? "✓ " : "") + t("trip.queue.alerts")}
                  onPress={async () => {
                    if (notify) setNotify(false);
                    else if (await allowQueueAlert(t).catch(() => false)) setNotify(true);
                    else setError(true);
                  }}
                />
              )}
              <Button
                kind="secondary"
                disabled={busy}
                label={t("trip.queue.leave")}
                onPress={() => void change({ action: "leave", ticket: mine.ticket })}
              />
            </>
          ) : (
            <>
              <Small>
                {mine?.state === "SERVED"
                  ? t("trip.queue.served")
                  : mine?.state === "EXPIRED"
                    ? t("trip.queue.expired")
                    : t("trip.queue.waiting") + " · " + board.people}
              </Small>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <Button label="−" disabled={pax === 1} onPress={() => setPax(pax - 1)} />
                <Small>
                  {t("trip.queue.pax")} · {pax}
                </Small>
                <Button label="+" disabled={pax === 10} onPress={() => setPax(pax + 1)} />
              </View>
              <Button
                disabled={busy || board.paused}
                label={t("trip.queue.join")}
                onPress={() => void change({ action: "join", pax })}
              />
            </>
          )}
        </>
      )}
    </Card>
  );
}
