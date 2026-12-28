import { offlineBlock } from "@mds/pass-check";
import { templeRoleAllows, type OfflinePack, type ScanOutcome, type ScanResult } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { Badge, Body, Button, Card, Choices, Field, Heading, Notice, Screen, Small } from "@/components/ui";
import { formatClock, formatTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import {
  checkOffline,
  acknowledge,
  updateList,
  downloadPack,
  loadPack,
  problems as loadProblems,
  queueAdmission,
  queued,
  type SyncProblem,
  sync,
} from "@/lib/scanner";
import { api, problemText, useSession } from "@/lib/session";
import { space } from "@/lib/theme";

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

interface Shown {
  code: string;
  result: ScanResult;
  offline: boolean;
  ref: string | null;
  title: string | null;
  remaining: number;
  pax: number;
  demo: boolean;
}

export default function ScannerScreen() {
  const { t, locale } = useI18n();
  const { session, refresh } = useSession();
  useFocusEffect(
    useCallback(() => {
      void refresh();
      return () => setDesignated(false);
    }, [refresh]),
  );
  const temples =
    session.status === "signed-in"
      ? session.memberships.filter((m) => templeRoleAllows(m.role, "checkin.perform"))
      : [];
  const [selection, setTempleId] = useState<string | null>(temples[0]?.templeId ?? null);
  const templeId = temples.find((m) => m.templeId === selection)?.templeId ?? null;
  const [pack, setPack] = useState<OfflinePack | null>(null);
  const [code, setCode] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [issues, setIssues] = useState<SyncProblem[]>([]);
  const [designated, setDesignated] = useState(false);
  const [camera, setCamera] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const lastScan = useRef("");

  useEffect(() => {
    if (!templeId) {
      setDesignated(false);
      setShown(null);
      setPack(null);
      setIssues([]);
      setPending(0);
      setCamera(false);
      if (temples[0]) setTempleId(temples[0].templeId);
    }
  }, [templeId, temples[0]?.templeId]);

  const storageError = useCallback(() => setError(t("scanner.storageError")), [t]);
  const refreshQueue = useCallback(async () => {
    if (!templeId) return;
    setPending((await queued()).filter((q) => q.templeId === templeId).length);
    setIssues((await loadProblems()).filter((q) => !q.templeId || q.templeId === templeId));
  }, [templeId]);

  const trySync = useCallback(async () => {
    try {
      if (!templeId || !(await queued()).some((q) => q.templeId === templeId)) return;
      const r = await sync(templeId);
      if (r.sent) {
        setDesignated(false);
        setPack(null);
        setShown(null);
        const refused = (await loadProblems()).some((p) => !p.templeId || p.templeId === templeId);
        setNote(refused ? null : t("scanner.synced", { count: r.sent }));
        if (!r.left)
          void downloadPack(templeId)
            .then(setPack)
            .catch(() => setPack(null));
      }
      await refreshQueue();
    } catch {
      storageError();
    }
  }, [refreshQueue, storageError, t, templeId]);

  useEffect(() => {
    let current = true;
    if (templeId)
      void loadPack(templeId).then((value) => {
        if (current) setPack(value);
      });
    return () => {
      current = false;
    };
  }, [templeId]);

  useFocusEffect(
    useCallback(() => {
      void refreshQueue().then(trySync).catch(storageError);
      const timer = setInterval(() => void trySync(), 15_000);
      return () => clearInterval(timer);
    }, [refreshQueue, trySync, storageError]),
  );

  async function download() {
    if (!templeId) return;
    setBusy(true);
    setError(null);
    try {
      const p = await downloadPack(templeId);
      if (p) {
        setPack(p);
        setDesignated(false);
        setShown(null);
      } else setError(t("scanner.downloadFailed"));
    } catch {
      setError(t("scanner.downloadFailed"));
    } finally {
      setBusy(false);
    }
  }

  function showOffline(c: string) {
    if (!pack || !templeId || pack.templeId !== templeId) {
      setError(t("scanner.offlineNoList"));
      return;
    }
    void Promise.all([queued(), loadPack(templeId), loadProblems()])
      .then(([q, saved, conflicts]) => {
        if (!saved || saved.templeId !== templeId) return setError(t("scanner.refresh"));
        const r = checkOffline(c, saved, q);
        if (r.result === "VALID") {
          const reason = offlineBlock(saved, q, conflicts, templeId, c, 1);
          if (reason) return setError(t(reason));
        }
        setShown({
          code: c,
          result: r.result,
          offline: true,
          ref: r.ref,
          title: r.booking
            ? `${r.booking.darshanTypeName} · ${formatTime(r.booking.localStart)}–${formatTime(r.booking.localEnd)}`
            : null,
          remaining: r.remaining,
          pax: r.booking?.pax ?? 0,
          demo: r.booking?.demo ?? false,
        });
        setCount(1);
      })
      .catch(storageError);
  }

  function showOnline(c: string, o: ScanOutcome) {
    const b = o.booking;
    setShown({
      code: c,
      result: o.result,
      offline: false,
      ref: b?.ref ?? null,
      title: b ? `${b.darshanTypeName} · ${formatTime(b.localStart)}–${formatTime(b.localEnd)}` : null,
      remaining: b?.remaining ?? 0,
      pax: b?.pax ?? 0,
      demo: b?.demo ?? false,
    });
    setCount(1);
  }

  async function check(raw: string) {
    const c = raw.trim();
    if (!c || !templeId) return;
    setShown(null);
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const { data, error: err } = await api.POST("/v1/temples/{templeId}/check-ins/verify", {
        params: { path: { templeId } },
        body: { code: c },
      });
      if (data) showOnline(c, data);
      else setError(problemText(err, t("web.apiUnavailable")));
    } catch {
      showOffline(c); // no network: decide from the downloaded list
    } finally {
      setBusy(false);
    }
  }

  async function admit() {
    if (!shown || !templeId || !shown.ref) return;
    setBusy(true);
    setError(null);
    const key = newKey();
    const queueIt = async () => {
      const blocked = await queueAdmission(
        {
          key,
          templeId,
          code: shown.code,
          ref: shown.ref!,
          admit: count,
          at: new Date().toISOString(),
          deviceId: shown.offline ? "mobile-offline" : "mobile",
        },
        true,
      );
      if (blocked) {
        setError(t(blocked));
        setShown(null);
        return;
      }
      setNote(t("scanner.admittedOffline", { count }));
      setShown(null);
      setCode("");
      await refreshQueue();
    };
    try {
      if (shown.offline) {
        if (!designated) return setError(t("scanner.handover"));
        return await queueIt().catch(storageError);
      }
      const waiting = await queued().catch(() => null);
      if (!waiting) return storageError();
      if (waiting.some((q) => q.templeId === templeId && q.ref === shown.ref))
        return setError(t("scanner.uncertain"));
      const { data, error: err } = await api.POST("/v1/temples/{templeId}/check-ins", {
        params: { path: { templeId }, header: { "Idempotency-Key": key } },
        body: { code: shown.code, admit: count, deviceId: "mobile" },
      });
      if (data?.result === "VALID") {
        await updateList(
          templeId,
          shown.ref,
          data.booking?.admitted ?? shown.pax - shown.remaining + count,
        ).catch(storageError);
        setNote(t("scan.admitted", { count: data.admittedNow ?? count }));
        setShown(null);
        setCode("");
      } else if (data) showOnline(shown.code, data);
      else setError(problemText(err, t("web.apiUnavailable")));
    } catch {
      if (designated) await queueIt().catch(storageError);
      else {
        setShown(null);
        setError(t("scanner.uncertain"));
      }
    } finally {
      setBusy(false);
    }
  }

  if (!templeId)
    return (
      <Screen>
        <Notice>{t("scanner.noAccess")}</Notice>
      </Screen>
    );

  const valid = shown?.result === "VALID";
  return (
    <Screen testID="scanner-screen">
      <Small>{t("scanner.intro")}</Small>
      {temples.length > 1 && templeId && (
        <Choices
          label={t("scanner.temple")}
          options={temples.map((m) => m.templeId)}
          value={templeId}
          onChange={(id) => {
            setTempleId(id);
            setDesignated(false);
            setPack(null);
            setIssues([]);
            setNote(null);
            setError(null);
            setShown(null);
          }}
          render={(id) => temples.find((m) => m.templeId === id)?.templeName ?? id}
        />
      )}

      <Card>
        <Heading level={2}>{t("scanner.offlineTitle")}</Heading>
        <Small>
          {pack && pack.templeId === templeId
            ? t("scanner.listSaved", {
                count: pack.bookings.length,
                date: pack.date,
                time: formatClock(pack.generatedAt, locale),
              })
            : t("scanner.listMissing")}
        </Small>
        <Small>{t("scanner.handover")}</Small>
        {pack?.templeId === templeId && (
          <Button
            kind="secondary"
            label={t(designated ? "scanner.end" : "scanner.designate")}
            onPress={() => {
              setDesignated(!designated);
              setError(null);
            }}
          />
        )}
        <Button kind="secondary" label={t("scanner.download")} busy={busy} onPress={() => void download()} />
        {pending > 0 && (
          <>
            <Body>{t("scanner.pending", { count: pending })}</Body>
            <Button kind="secondary" label={t("scanner.syncNow")} onPress={() => void trySync()} />
          </>
        )}
      </Card>

      {issues.length > 0 && (
        <Card>
          <Heading level={2}>{t("scanner.problemsTitle")}</Heading>
          <Notice tone="error">{t("scanner.reviewFirst")}</Notice>
          {issues.map((p, i) => (
            <View key={p.key ?? i}>
              <Body>
                {p.ref} · {p.admit} ·{" "}
                {p.result === "ERROR" ? p.message : t(`scan.result.${p.result}` as MessageKey)}
              </Body>
              {p.at && <Small>{formatClock(p.at, locale)}</Small>}
              <Button
                kind="secondary"
                label={t("scanner.ack")}
                onPress={() => void acknowledge(p).then(refreshQueue).catch(storageError)}
              />
            </View>
          ))}
        </Card>
      )}

      {note && <Notice>{note}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <Card>
        {Platform.OS !== "web" &&
          (camera && permission?.granted ? (
            <View style={{ gap: space.sm }}>
              <CameraView
                style={{ width: "100%", aspectRatio: 1, borderRadius: 12 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={({ data }) => {
                  if (busy || data === lastScan.current) return;
                  lastScan.current = data;
                  setCode(data);
                  void check(data);
                }}
              />
              <Small>{t("scan.cameraHelp")}</Small>
              <Button kind="secondary" label={t("scan.stopCamera")} onPress={() => setCamera(false)} />
            </View>
          ) : (
            <Button
              label={t("scan.startCamera")}
              onPress={async () => {
                lastScan.current = "";
                if (!permission?.granted && !(await requestPermission()).granted) {
                  setError(t("scanner.cameraDenied"));
                  return;
                }
                setCamera(true);
              }}
            />
          ))}
        <Field
          label={t("scan.code")}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          onSubmitEditing={() => void check(code)}
        />
        <Button
          kind={Platform.OS === "web" ? "primary" : "secondary"}
          label={busy ? t("scan.checking") : t("scan.check")}
          disabled={busy || !code.trim()}
          onPress={() => void check(code)}
        />
      </Card>

      {shown && (
        <Card testID="scan-result">
          <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
            <Badge
              label={t(`scan.result.${shown.result}` as MessageKey)}
              tone={valid ? "success" : "danger"}
            />
            {shown.offline && <Badge label={t("scanner.checkedOffline")} tone="warning" />}
            {shown.demo && <Badge label={t("scan.demo")} tone="warning" />}
          </View>
          {shown.ref && (
            <Body style={{ fontSize: 20, fontWeight: "700", letterSpacing: 1 }}>{shown.ref}</Body>
          )}
          {shown.title && <Body>{shown.title}</Body>}
          {shown.pax > 0 && (
            <Small>{t("scan.remaining", { remaining: shown.remaining, pax: shown.pax })}</Small>
          )}
          {shown.offline && <Small>{t("scanner.offlineHelp")}</Small>}
          {valid && shown.remaining > 0 && (
            <>
              <Choices
                label={t("scan.admitCount")}
                options={Array.from({ length: shown.remaining }, (_, i) => i + 1)}
                value={count}
                onChange={setCount}
              />
              <Button label={t("scan.admit")} busy={busy} onPress={() => void admit()} />
            </>
          )}
          <Button
            kind="secondary"
            label={t("scan.next")}
            onPress={() => {
              setShown(null);
              setCode("");
              lastScan.current = "";
            }}
          />
        </Card>
      )}
    </Screen>
  );
}
