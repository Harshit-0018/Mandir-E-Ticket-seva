"use client";

import type { GateOptions, OfflinePack, ScanOutcome, ScanResult } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Badge, Button, cx, PageHeader, SelectField, TextField } from "@mds/ui-web";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { AlertOfficeButton } from "@/components/staff-alerts";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import {
  acknowledge,
  updateList,
  downloadPack,
  isOffline,
  loadPack,
  problems as savedProblems,
  queueAdmission,
  queued,
  sync,
} from "@/lib/offline-gate";
import { deviceId, startQrLoop } from "@/lib/qr-scanner";
import { offlineBlock, checkOffline, type SyncProblem } from "@mds/pass-check";

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const dateFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** Colour + icon + words: meaning never rests on colour alone. */
const STYLE: Record<ScanResult, { cls: string; icon: string }> = {
  VALID: { cls: "border-success bg-success/10", icon: "✓" },
  ALREADY_USED: { cls: "border-warning bg-warning/10", icon: "!" },
  TOO_EARLY: { cls: "border-warning bg-warning/10", icon: "!" },
  TOO_LATE: { cls: "border-danger bg-danger/10", icon: "✕" },
  CANCELLED: { cls: "border-danger bg-danger/10", icon: "✕" },
  NO_SHOW: { cls: "border-danger bg-danger/10", icon: "✕" },
  WRONG_TEMPLE: { cls: "border-danger bg-danger/10", icon: "✕" },
  INVALID: { cls: "border-danger bg-danger/10", icon: "✕" },
  NOT_FOUND: { cls: "border-danger bg-danger/10", icon: "✕" },
};

type Camera = "off" | "starting" | "on" | "blocked" | "unavailable";

/** Solid full-screen colours for gate mode; the icon and words carry the meaning too. */
const GATE_STYLE: Record<ScanResult, string> = {
  VALID: "bg-success",
  ALREADY_USED: "bg-warning",
  TOO_EARLY: "bg-warning",
  TOO_LATE: "bg-danger",
  CANCELLED: "bg-danger",
  NO_SHOW: "bg-danger",
  WRONG_TEMPLE: "bg-danger",
  INVALID: "bg-danger",
  NOT_FOUND: "bg-danger",
};

/** A short tone and vibration per result: rising for entry, a single beep for a valid pass, low twice for a refusal. */
function feedback(kind: "admitted" | "valid" | "refused", sound: boolean) {
  try {
    navigator.vibrate?.(kind === "refused" ? [180, 90, 180] : kind === "admitted" ? [60, 40, 60] : 80);
  } catch {
    /* no vibration */
  }
  if (!sound) return;
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = kind === "refused" ? [220, 0, 220] : kind === "admitted" ? [660, 880] : [880];
    notes.forEach((f, i) => {
      if (!f) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = f;
      osc.type = kind === "refused" ? "square" : "sine";
      gain.gain.value = 0.12;
      osc.connect(gain).connect(ctx.destination);
      const at = ctx.currentTime + i * 0.16;
      osc.start(at);
      osc.stop(at + 0.13);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* audio unavailable */
  }
}

function Scanner() {
  const { templeId } = useParams<{ templeId: string }>();
  const [gates, setGates] = useState<GateOptions["items"]>([]);
  const [gateId, setGateId] = useState("");
  const [code, setCode] = useState("");
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [scanned, setScanned] = useState<string | null>(null);
  const [admitCount, setAdmitCount] = useState(1);
  const [busy, setBusy] = useState<"check" | "admit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState<Camera>("off");
  const [history, setHistory] = useState<{ at: number; text: string }[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const admitKey = useRef<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const [gateMode, setGateMode] = useState(false);
  const [sound, setSound] = useState(true);
  const [typing, setTyping] = useState(false);
  // Offline-tolerant scanning (ADR-055): the day's list on this device, and admissions waiting to be sent.
  const [pack, setPack] = useState<OfflinePack | null>(null);
  const [designated, setDesignated] = useState(false);
  const [offlineResult, setOfflineResult] = useState(false);
  const [pending, setPending] = useState(0);
  const [refused, setRefused] = useState<SyncProblem[]>([]);
  const [synced, setSynced] = useState<number | null>(null);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    void api.GET("/v1/temples/{templeId}/gates", { params: { path: { templeId } } }).then(({ data }) => {
      if (!data) return;
      setGates(data.items);
      try {
        const saved = window.sessionStorage.getItem(`mds.scanner.gate.${templeId}`);
        if (saved && data.items.some((g) => g.id === saved)) setGateId(saved);
      } catch {
        /* storage unavailable */
      }
    });
  }, [templeId]);

  const stopCamera = useCallback(() => {
    stopLoopRef.current?.();
    stopLoopRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setCamera((c) => (c === "on" || c === "starting" ? "off" : c));
  }, []);
  useEffect(() => stopCamera, [stopCamera]);

  const refreshPack = useCallback(async () => {
    const fresh = await downloadPack(templeId);
    setPack(fresh ?? loadPack(templeId));
  }, [templeId]);
  const flush = useCallback(async () => {
    try {
      const r = await sync(deviceId(), templeId);
      setPending(r.left);
      const issues = savedProblems().filter((p) => !p.templeId || p.templeId === templeId);
      setRefused(issues);
      if (issues.length) setSynced(null);
      if (r.sent) {
        setDesignated(false);
        setPack(null);
        setSynced(issues.length ? null : r.sent);
        if (!r.left) await refreshPack();
      }
    } catch {
      setError(t("scanner.storageError"));
    }
  }, [templeId, refreshPack, t]);
  useEffect(() => {
    setDesignated(false);
    setPack(loadPack(templeId));
    try {
      setPending(queued().filter((q) => q.templeId === templeId).length);
      setRefused(savedProblems().filter((p) => !p.templeId || p.templeId === templeId));
    } catch {
      setError(t("scanner.storageError"));
    }
    void refreshPack();
    void flush();
    const online = () => {
      setDesignated(false);
      void flush().then(refreshPack);
    };
    window.addEventListener("online", online);
    const timer = window.setInterval(() => void flush(), 30_000);
    return () => {
      window.removeEventListener("online", online);
      window.clearInterval(timer);
    };
  }, [templeId, refreshPack, flush]);

  /** Decides from the saved list when there is no network. Returns false when there is no list. */
  function checkLocally(code: string): boolean {
    const saved = loadPack(templeId);
    if (!saved) return false;
    let r;
    try {
      const rows = queued();
      r = checkOffline(code, saved, rows);
      if (r.result === "VALID") {
        const reason = offlineBlock(saved, rows, savedProblems(), templeId, code, 1);
        if (reason) {
          setError(t(reason));
          return true;
        }
      }
    } catch {
      setError(t("scanner.storageError"));
      return true;
    }
    const b = r.booking;
    setScanned(code);
    setOfflineResult(true);
    setOutcome({
      result: r.result,
      message: t("scanner.offlineHelp"),
      method: code.startsWith("v4.public.") ? "QR" : "MANUAL",
      booking: b
        ? {
            ref: b.ref,
            status: b.status,
            darshanTypeName: b.darshanTypeName,
            localDate: saved.date,
            localStart: b.localStart,
            localEnd: b.localEnd,
            pax: b.pax,
            admitted: b.pax - r.remaining,
            remaining: r.remaining,
            attendees: [],
            demo: b.demo,
          }
        : null,
      window: b ? { opensAt: b.opensAt, closesAt: b.closesAt } : null,
      firstAdmittedAt: null,
      admittedNow: null,
    });
    setAdmitCount(Math.max(1, r.remaining));
    return true;
  }

  const check = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return;
      setBusy("check");
      setError(null);
      setOutcome(null);
      setOfflineResult(false);
      admitKey.current = null;
      if (navigator.onLine === false) {
        if (!checkLocally(trimmed)) setError(t("scanner.offlineNoList"));
        setBusy(null);
        return;
      }
      try {
        const { data, error: err } = await api.POST("/v1/temples/{templeId}/check-ins/verify", {
          params: { path: { templeId } },
          body: { code: trimmed, ...(gateId ? { gateId } : {}) },
        });
        if (data) {
          setScanned(trimmed);
          setOutcome(data);
          setAdmitCount(Math.max(1, data.booking?.remaining ?? 1));
          if (data.result !== "VALID")
            setHistory((h) =>
              [
                {
                  at: Date.now(),
                  text: `${data.booking?.ref ?? "—"}: ${t(`scan.result.${data.result}` as MessageKey)}`,
                },
                ...h,
              ].slice(0, 10),
            );
          requestAnimationFrame(() => resultRef.current?.focus());
        } else setError(problemMessage(err));
      } catch (e) {
        if (!isOffline(e)) setError(t("common.networkError"));
        else if (!checkLocally(trimmed)) setError(t("scanner.offlineNoList"));
      } finally {
        setBusy(null);
      }
    },
    [templeId, gateId],
  );

  // Sound and vibration for every result, so staff need not read the screen in a crowd.
  useEffect(() => {
    if (!outcome) return;
    feedback(outcome.admittedNow ? "admitted" : outcome.result === "VALID" ? "valid" : "refused", sound);
    // Only when a new result arrives.
  }, [outcome]);

  async function startCamera() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) return setCamera("unavailable");
    setCamera("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      setCamera("on");
      stopLoopRef.current = await startQrLoop(video, (value) => {
        stopCamera();
        setCode("");
        void check(value);
      });
    } catch (e) {
      stopCamera();
      setCamera(e instanceof DOMException && e.name === "NotFoundError" ? "unavailable" : "blocked");
    }
  }

  async function admit(count = admitCount) {
    if (!scanned || !outcome?.booking) return;
    setBusy("admit");
    setError(null);
    admitKey.current ??= crypto.randomUUID();
    if (offlineResult) return admitOffline(count);
    try {
      if (queued().some((q) => q.templeId === templeId && q.ref === outcome.booking!.ref)) {
        setBusy(null);
        setError(t("scanner.uncertain"));
        return;
      }
    } catch {
      setBusy(null);
      setError(t("scanner.storageError"));
      return;
    }
    try {
      const { data, error: err } = await api.POST("/v1/temples/{templeId}/check-ins", {
        params: { path: { templeId }, header: { "Idempotency-Key": admitKey.current } },
        body: { code: scanned, admit: count, deviceId: deviceId(), ...(gateId ? { gateId } : {}) },
      });
      if (data) {
        setOutcome(data);
        admitKey.current = null;
        // Keep the saved list current, so a later offline check knows who has already entered.
        if (data.admittedNow && data.booking) {
          try {
            updateList(templeId, data.booking.ref, data.booking.admitted);
          } catch {
            setError(t("scanner.storageError"));
          }
          void refreshPack();
        }
        if (data.admittedNow)
          setHistory((h) =>
            [
              {
                at: Date.now(),
                text: `${data.booking!.ref}: ${t("scan.admitted", { count: data.admittedNow! })}`,
              },
              ...h,
            ].slice(0, 10),
          );
        requestAnimationFrame(() => resultRef.current?.focus());
      } else {
        admitKey.current = null;
        setError(problemMessage(err));
      }
    } catch (e) {
      // The network dropped between the check and the admission: admit from the saved list instead.
      if (isOffline(e)) {
        if (designated && loadPack(templeId)) return admitOffline(count);
        return setError(t("scanner.uncertain"));
      }
      setError(t("common.networkError")); // the same key is reused on retry, so a retry cannot admit twice
    } finally {
      setBusy(null);
    }
  }

  /** Queues the admission with its idempotency key; it is sent when the network returns. */
  function admitOffline(count: number) {
    const b = outcome?.booking;
    if (!scanned || !b) return setBusy(null);
    const key = admitKey.current ?? crypto.randomUUID();
    setBusy(null);
    if (!designated) return setError(t("scanner.handover"));
    try {
      const reason = queueAdmission({
        key,
        templeId,
        code: scanned,
        ref: b.ref,
        admit: count,
        at: new Date().toISOString(),
        deviceId: deviceId(),
        ...(gateId ? { gateId } : {}),
      });
      if (reason) return setError(t(reason));
      setPending(queued().filter((q) => q.templeId === templeId).length);
      setSynced(null);
    } catch {
      return setError(t("scanner.storageError"));
    }
    admitKey.current = null;

    setOfflineResult(true);
    setOutcome({
      ...outcome!,
      result: "VALID",
      booking: { ...b, admitted: b.admitted + count, remaining: b.remaining - count },
      admittedNow: count,
    });
    setHistory((h) =>
      [{ at: Date.now(), text: `${b.ref}: ${t("scanner.admittedOffline", { count })}` }, ...h].slice(0, 10),
    );
    setBusy(null);
  }

  function next() {
    setOutcome(null);
    setOfflineResult(false);
    setScanned(null);
    setCode("");
    setError(null);
    setTyping(false);
    if (camera === "off") void startCamera();
  }

  // Gate mode: full screen, screen kept awake, camera restarted in the big view.
  async function enterGateMode() {
    stopCamera();
    setGateMode(true);
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      /* not allowed: the overlay still covers the page */
    }
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> };
      };
      wakeLock.current = (await nav.wakeLock?.request("screen")) ?? null;
    } catch {
      /* screen may dim */
    }
  }
  function exitGateMode() {
    stopCamera();
    setGateMode(false);
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }
  useEffect(() => {
    if (gateMode && !outcome) void startCamera();
    // Start the camera when the gate view opens.
  }, [gateMode]);
  // After people are admitted in gate mode, go back to scanning by itself.
  useEffect(() => {
    if (!gateMode || !outcome?.admittedNow) return;
    const id = setTimeout(next, 2500);
    return () => clearTimeout(id);
  }, [gateMode, outcome]);

  function submit(e: FormEvent) {
    e.preventDefault();
    void check(code);
  }

  const b = outcome?.booking;
  const style = outcome ? STYLE[outcome.result] : null;
  const listLine = pack
    ? t("scanner.listSaved", {
        date: dateFmt.format(new Date(`${pack.date}T00:00:00Z`)),
        count: pack.bookings.length,
        time: timeFmt.format(new Date(pack.generatedAt)),
      })
    : t("scanner.listMissing");
  const gateName = gates.find((g) => g.id === gateId)?.name;

  if (gateMode)
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("gate.dialog")}
        className="fixed inset-0 z-50 flex flex-col bg-background"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {t("gate.mode")}
              {gateName ? ` · ${gateName}` : ""}
            </p>
            <p className="truncate text-xs text-text-muted" data-testid="gate-offline-status">
              {listLine}
              {pending > 0 && <> · {t("scanner.pending", { count: pending })}</>}
            </p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {pack && (
              <Button
                variant="secondary"
                aria-pressed={designated}
                onClick={() => {
                  setDesignated(!designated);
                  setError(null);
                }}
              >
                {t(designated ? "scanner.end" : "scanner.designate")}
              </Button>
            )}
            <AlertOfficeButton templeId={templeId} gateId={gateId} size="sm" />
            <Button size="sm" variant="secondary" onClick={() => setSound((v) => !v)} aria-pressed={sound}>
              {sound ? t("gate.soundOn") : t("gate.soundOff")}
            </Button>
            <Button size="sm" variant="secondary" onClick={exitGateMode}>
              {t("gate.exit")}
            </Button>
          </div>
        </div>

        <div className="relative flex flex-1 flex-col bg-black">
          <video
            ref={videoRef}
            muted
            playsInline
            aria-label={t("scan.videoLabel")}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            hidden={camera !== "on" && camera !== "starting"}
            className="pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[70%] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border-4 border-white/90"
          />
          <div className="relative mt-auto flex flex-col gap-3 bg-gradient-to-t from-black/85 to-transparent p-5 pt-16 text-white">
            <p className="text-2xl font-bold">{busy === "check" ? t("scan.checking") : t("gate.ready")}</p>
            <p>{t("gate.point")}</p>
            {(camera === "blocked" || camera === "unavailable") && (
              <p className="rounded-md bg-white px-3 py-2 text-danger">
                {camera === "blocked" ? t("scan.cameraBlocked") : t("scan.noCamera")}
              </p>
            )}
            {camera === "off" && (
              <Button className="self-start" onClick={() => void startCamera()}>
                {t("scan.startCamera")}
              </Button>
            )}
            {typing || camera === "blocked" || camera === "unavailable" ? (
              <form onSubmit={submit} className="flex items-end gap-2 rounded-lg bg-background p-3 text-text">
                <div className="min-w-0 flex-1">
                  <TextField
                    label={t("scan.code")}
                    value={code}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </div>
                <Button type="submit" loading={busy === "check"}>
                  {t("scan.check")}
                </Button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setTyping(true)}
                className="self-start underline underline-offset-4"
              >
                {t("gate.typeCode")}
              </button>
            )}
            {error && <p className="rounded-md bg-white px-3 py-2 text-danger">{error}</p>}
          </div>
          {outcome && (
            <div
              ref={resultRef}
              tabIndex={-1}
              role="status"
              className={cx(
                "absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 overflow-y-auto p-6 text-center text-background focus:outline-none",
                GATE_STYLE[outcome.result],
              )}
            >
              <span aria-hidden="true" className="text-8xl leading-none font-bold">
                {outcome.admittedNow ? "✓" : style?.icon}
              </span>
              <p className="text-4xl font-bold">
                {outcome.admittedNow
                  ? t("scan.admitted", { count: outcome.admittedNow })
                  : t(`scan.result.${outcome.result}` as MessageKey)}
              </p>
              {offlineResult && (
                <p className="rounded-md bg-background px-3 py-1 font-semibold text-text">
                  {t("scanner.checkedOffline")}
                </p>
              )}
              {outcome.result !== "VALID" && <p className="max-w-md text-lg">{outcome.message}</p>}
              {b && (
                <>
                  <p className="text-2xl font-semibold">
                    {t("gate.people", { count: b.pax })} · {b.darshanTypeName}
                  </p>
                  <p className="text-lg">
                    {b.localStart}–{b.localEnd} · <span className="font-mono tracking-wider">{b.ref}</span>
                    {b.demo && <> · {t("scan.demo")}</>}
                  </p>
                  <p className="text-xl font-semibold">
                    {t("scan.remaining", { remaining: b.remaining, pax: b.pax })}
                  </p>
                </>
              )}
              {outcome.result === "VALID" && b && b.remaining > 0 && !outcome.admittedNow && (
                <div className="flex w-full max-w-md flex-col gap-3">
                  <button
                    type="button"
                    disabled={busy === "admit"}
                    onClick={() => void admit(b.remaining)}
                    className="min-h-20 rounded-xl bg-background text-2xl font-bold text-text shadow-lg active:scale-[0.98] disabled:opacity-60"
                  >
                    {t("gate.admitAll", { count: b.remaining })}
                  </button>
                  {b.remaining > 1 && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="text-sm font-semibold">{t("gate.admitSome")}:</span>
                      {Array.from({ length: Math.min(b.remaining - 1, 9) }, (_, i) => i + 1).map((n) => (
                        <button
                          key={n}
                          type="button"
                          disabled={busy === "admit"}
                          onClick={() => void admit(n)}
                          className="size-12 rounded-lg border-2 border-background text-lg font-bold"
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {error && <p className="rounded-md bg-background px-3 py-2 text-danger">{error}</p>}
              <button
                type="button"
                onClick={next}
                className="mt-2 min-h-14 w-full max-w-md rounded-xl border-2 border-background text-xl font-semibold"
              >
                {t("gate.scanNext")}
              </button>
            </div>
          )}
        </div>
      </div>
    );

  return (
    <>
      <PageHeader
        title={t("scan.title")}
        help={t("scan.subtitle")}
        helpLabel={t("console.howItWorks")}
        actions={
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <Button onClick={() => void enterGateMode()}>{t("gate.mode")}</Button>
              <AlertOfficeButton templeId={templeId} gateId={gateId} />
            </div>
            <span className="max-w-xs text-xs text-text-muted sm:text-right">{t("gate.modeHelp")}</span>
          </div>
        }
      />

      {gates.length > 0 && (
        <div className="max-w-xs">
          <SelectField
            label={t("scan.gate")}
            value={gateId}
            onChange={(e) => {
              setGateId(e.target.value);
              try {
                window.sessionStorage.setItem(`mds.scanner.gate.${templeId}`, e.target.value);
              } catch {
                /* storage unavailable */
              }
            }}
          >
            <option value="">{t("scan.anyGate")}</option>
            {gates.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </SelectField>
        </div>
      )}

      <section
        aria-labelledby="offline-title"
        className="flex flex-col gap-2 rounded-lg border border-border p-4"
        data-testid="offline-list"
      >
        <h2 id="offline-title" className="font-semibold">
          {t("scanner.offlineTitle")}
        </h2>
        <p className="text-sm text-text-muted">{listLine}</p>
        <p className="text-sm">{t("scanner.handover")}</p>
        {pack && (
          <Button
            variant="secondary"
            aria-pressed={designated}
            onClick={() => {
              setDesignated(!designated);
              setError(null);
            }}
          >
            {t(designated ? "scanner.end" : "scanner.designate")}
          </Button>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void refreshPack()}>
            {t("scanner.download")}
          </Button>
          {pending > 0 && (
            <>
              <span className="text-sm font-medium">{t("scanner.pending", { count: pending })}</span>
              <Button size="sm" variant="secondary" onClick={() => void flush()}>
                {t("scanner.syncNow")}
              </Button>
            </>
          )}
        </div>
        {synced !== null && <Alert tone="success">{t("scanner.synced", { count: synced })}</Alert>}
        {refused.length > 0 && (
          <Alert tone="error">
            <p className="font-semibold">{t("scanner.problemsTitle")}</p>
            <p>{t("scanner.reviewFirst")}</p>
            <ul className="mt-1 list-disc pl-5">
              {refused.map((r, i) => (
                <li key={`${r.ref}-${i}`}>
                  <span className="font-mono">{r.ref}</span> ({r.admit}): {r.message || r.result}{" "}
                  {r.at && timeFmt.format(new Date(r.at))}
                  <Button
                    variant="secondary"
                    onClick={() => {
                      try {
                        acknowledge(r);
                        setRefused(savedProblems().filter((p) => !p.templeId || p.templeId === templeId));
                      } catch {
                        setError(t("scanner.storageError"));
                      }
                    }}
                  >
                    {t("scanner.ack")}
                  </Button>
                </li>
              ))}
            </ul>
          </Alert>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-4">
          <div
            className="relative overflow-hidden rounded-lg border border-border bg-black/90"
            hidden={camera !== "on" && camera !== "starting"}
          >
            <video
              ref={videoRef}
              muted
              playsInline
              aria-label={t("scan.videoLabel")}
              className="aspect-square w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[15%] rounded-lg border-4 border-white/80"
            />
          </div>
          {camera === "on" || camera === "starting" ? (
            <>
              <p className="text-sm text-text-muted">{t("scan.cameraHelp")}</p>
              <Button variant="secondary" className="self-start" onClick={stopCamera}>
                {t("scan.stopCamera")}
              </Button>
            </>
          ) : (
            <Button className="self-start" onClick={() => void startCamera()}>
              {t("scan.startCamera")}
            </Button>
          )}
          {camera === "blocked" && <Alert tone="error">{t("scan.cameraBlocked")}</Alert>}
          {camera === "unavailable" && <Alert tone="info">{t("scan.noCamera")}</Alert>}

          <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1">
              <TextField
                label={t("scan.code")}
                value={code}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary" loading={busy === "check"}>
              {t("scan.check")}
            </Button>
          </form>
          {error && <Alert tone="error">{error}</Alert>}
        </section>

        <section aria-live="polite" className="min-w-0">
          {outcome && style && (
            <div
              ref={resultRef}
              tabIndex={-1}
              role="status"
              className={`flex flex-col gap-3 rounded-lg border-4 p-5 focus:outline-none ${style.cls}`}
            >
              <p className="flex items-center gap-3 text-2xl font-bold">
                <span
                  aria-hidden="true"
                  className="flex size-10 items-center justify-center rounded-full border border-current text-xl"
                >
                  {style.icon}
                </span>
                {outcome.admittedNow
                  ? t("scan.admitted", { count: outcome.admittedNow })
                  : t(`scan.result.${outcome.result}` as MessageKey)}
              </p>
              {offlineResult && <Badge tone="warning">{t("scanner.checkedOffline")}</Badge>}
              {outcome.result !== "VALID" && <p>{outcome.message}</p>}
              {b && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg tracking-wider">{b.ref}</span>
                    {b.demo && <Badge tone="warning">{t("scan.demo")}</Badge>}
                  </div>
                  <p>
                    {t("scan.slot", {
                      darshan: b.darshanTypeName,
                      date: dateFmt.format(new Date(`${b.localDate}T00:00:00Z`)),
                      start: b.localStart,
                      end: b.localEnd,
                    })}
                  </p>
                  <p className="text-lg font-semibold">
                    {t("scan.remaining", { remaining: b.remaining, pax: b.pax })}
                  </p>
                  <ul className="list-disc pl-5 text-sm">
                    {b.attendees.map((a, i) => (
                      <li key={i}>
                        {a.displayName} ({t(`book.age.${a.ageBand}` as MessageKey)})
                      </li>
                    ))}
                  </ul>
                  {outcome.firstAdmittedAt && (
                    <p className="text-sm">
                      {t("scan.firstEntry", { time: timeFmt.format(new Date(outcome.firstAdmittedAt)) })}
                    </p>
                  )}
                  {outcome.window && outcome.result !== "VALID" && (
                    <p className="text-sm">
                      {t("scan.window", {
                        from: timeFmt.format(new Date(outcome.window.opensAt)),
                        until: timeFmt.format(new Date(outcome.window.closesAt)),
                      })}
                    </p>
                  )}
                </>
              )}
              {outcome.result === "VALID" && b && b.remaining > 0 && !outcome.admittedNow && (
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-44">
                    <SelectField
                      label={t("scan.admitCount")}
                      value={String(admitCount)}
                      onChange={(e) => setAdmitCount(Number(e.target.value))}
                    >
                      {Array.from({ length: b.remaining }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <Button loading={busy === "admit"} onClick={() => void admit()}>
                    {t("scan.admit")} {admitCount}
                  </Button>
                </div>
              )}
              <Button variant="secondary" className="self-start" onClick={next}>
                {t("scan.next")}
              </Button>
            </div>
          )}
          {history.length > 0 && (
            <div className="mt-6">
              <h2 className="mb-2 font-semibold">{t("scan.history")}</h2>
              <ul className="flex flex-col gap-1 text-sm">
                {history.map((h) => (
                  <li key={h.at} className="tabular-nums">
                    {timeFmt.format(new Date(h.at))} · {h.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

export default function ScanPage() {
  return (
    <AppShell>
      <Scanner />
    </AppShell>
  );
}
