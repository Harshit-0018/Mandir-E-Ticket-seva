"use client";

import type { GateOptions, ScanOutcome, ScanResult } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Badge, Button, PageHeader, SelectField, TextField } from "@mds/ui-web";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { deviceId, startQrLoop } from "@/lib/qr-scanner";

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

  const check = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return;
      setBusy("check");
      setError(null);
      setOutcome(null);
      admitKey.current = null;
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
      } catch {
        setError(t("common.networkError"));
      } finally {
        setBusy(null);
      }
    },
    [templeId, gateId],
  );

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

  async function admit() {
    if (!scanned || !outcome?.booking) return;
    setBusy("admit");
    setError(null);
    admitKey.current ??= crypto.randomUUID();
    try {
      const { data, error: err } = await api.POST("/v1/temples/{templeId}/check-ins", {
        params: { path: { templeId }, header: { "Idempotency-Key": admitKey.current } },
        body: { code: scanned, admit: admitCount, deviceId: deviceId(), ...(gateId ? { gateId } : {}) },
      });
      if (data) {
        setOutcome(data);
        admitKey.current = null;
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
    } catch {
      setError(t("common.networkError")); // the same key is reused on retry, so a retry cannot admit twice
    } finally {
      setBusy(null);
    }
  }

  function next() {
    setOutcome(null);
    setScanned(null);
    setCode("");
    setError(null);
    if (camera === "off") void startCamera();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void check(code);
  }

  const b = outcome?.booking;
  const style = outcome ? STYLE[outcome.result] : null;

  return (
    <>
      <PageHeader title={t("scan.title")} subtitle={t("scan.subtitle")} />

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
                  className="flex size-10 items-center justify-center rounded-full border-2 border-current text-xl"
                >
                  {style.icon}
                </span>
                {outcome.admittedNow
                  ? t("scan.admitted", { count: outcome.admittedNow })
                  : t(`scan.result.${outcome.result}` as MessageKey)}
              </p>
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
