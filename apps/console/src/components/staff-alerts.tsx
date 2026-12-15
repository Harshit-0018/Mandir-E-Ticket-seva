"use client";

import { type StaffAlert, type StaffAlertKind, StaffAlertKind as Kinds } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Button, cx, TextField } from "@mds/ui-web";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const ICON: Record<StaffAlertKind, string> = {
  CROWD_SURGE: "👥",
  MEDICAL: "✚",
  SECURITY: "⚠",
  LOST_PERSON: "🔍",
  SCANNER_PROBLEM: "▣",
  OTHER: "…",
};

const kindLabel = (k: StaffAlertKind) => t(`salert.kind.${k}` as MessageKey);

/**
 * "Alert the office" for staff at a gate: pick what is happening, add a note if needed, send. The office
 * sees it on the Operations page until someone marks it as dealt with (ADR-052).
 */
export function AlertOfficeButton({
  templeId,
  gateId,
  className,
  size,
}: {
  templeId: string;
  gateId?: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<StaffAlertKind | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open() {
    setKind(null);
    setNote("");
    setSent(false);
    setError(null);
    dialog.current?.showModal();
  }

  async function send() {
    if (!kind) return;
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await api.POST("/v1/temples/{templeId}/staff-alerts", {
        params: { path: { templeId } },
        body: { kind, gateId: gateId || null, ...(note.trim() ? { note: note.trim() } : {}) },
      });
      if (err) return setError(problemMessage(err));
      setSent(true);
      setTimeout(() => dialog.current?.close(), 1500);
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="danger" size={size} className={className} onClick={open}>
        {t("salert.button")}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="salert-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text backdrop:bg-black/50"
      >
        <div className="flex flex-col gap-4 p-5">
          <div>
            <h2 id="salert-title" className="text-xl font-semibold">
              {t("salert.title")}
            </h2>
            <p className="text-sm text-text-muted">{t("salert.help")}</p>
          </div>
          {sent ? (
            <Alert tone="success">{t("salert.sent")}</Alert>
          ) : (
            <>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{t("salert.choose")}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {Kinds.options.map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={kind === k}
                      onClick={() => setKind(k)}
                      className={cx(
                        "flex min-h-14 items-center gap-2 rounded-lg border-2 px-3 text-left font-semibold",
                        kind === k
                          ? "border-danger bg-danger/10 text-danger"
                          : "border-border bg-background hover:border-text/40",
                      )}
                    >
                      <span aria-hidden="true" className="text-lg">
                        {ICON[k]}
                      </span>
                      {kindLabel(k)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <TextField
                label={t("salert.note")}
                placeholder={t("salert.notePlaceholder")}
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
              />
              {error && <Alert tone="error">{error}</Alert>}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => dialog.current?.close()}>
                  {t("salert.cancel")}
                </Button>
                <Button variant="danger" disabled={!kind} loading={busy} onClick={() => void send()}>
                  {t("salert.send")}
                </Button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

function ago(iso: string): string {
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return t("salert.justNow");
  if (min < 60) return t("salert.minutesAgo", { count: min });
  return t("salert.hoursAgo", { count: Math.floor(min / 60) });
}

/** Two short high tones when a new gate alert arrives on the office screen. */
function chime() {
  try {
    const ctx = new AudioContext();
    [880, 1175].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = f;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.2);
      osc.stop(ctx.currentTime + i * 0.2 + 0.15);
    });
    setTimeout(() => void ctx.close(), 1000);
  } catch {
    /* browsers may block sound until the page is used */
  }
}

/** Office side: open gate alerts at the top of the Operations page, with a chime when a new one arrives. */
export function StaffAlertsBanner({
  templeId,
  alerts,
  canResolve,
  onChanged,
}: {
  templeId: string;
  alerts: StaffAlert[];
  canResolve: boolean;
  onChanged: () => void;
}) {
  const seen = useRef<Set<string> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ids = new Set(alerts.map((a) => a.id));
    if (seen.current && alerts.some((a) => !seen.current!.has(a.id))) chime();
    seen.current = ids;
  }, [alerts]);

  if (alerts.length === 0) return null;

  async function resolve(id: string) {
    setBusy(id);
    setError(null);
    try {
      const { error: err } = await api.POST("/v1/temples/{templeId}/staff-alerts/{alertId}/resolve", {
        params: { path: { templeId, alertId: id } },
      });
      if (err) setError(problemMessage(err));
      else onChanged();
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      aria-labelledby="salert-banner"
      role="alert"
      className="flex flex-col gap-3 rounded-lg border-2 border-danger bg-danger/5 p-4"
    >
      <h2 id="salert-banner" className="text-lg font-semibold text-danger">
        {t("salert.bannerTitle")} ({alerts.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {alerts.map((a) => (
          <li
            key={a.id}
            className="flex flex-col gap-2 rounded-md border border-danger/30 bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 gap-3">
              <span aria-hidden="true" className="text-2xl text-danger">
                {ICON[a.kind]}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{kindLabel(a.kind)}</p>
                {a.note && <p className="break-words">{a.note}</p>}
                <p className="text-sm text-text-muted">
                  {a.gateName ?? t("salert.noGate")} · {a.raisedBy} · {ago(a.raisedAt)}
                </p>
              </div>
            </div>
            {canResolve && (
              <Button
                variant="secondary"
                size="sm"
                loading={busy === a.id}
                onClick={() => void resolve(a.id)}
                className="shrink-0"
              >
                {t("salert.resolve")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && <Alert tone="error">{error}</Alert>}
    </section>
  );
}
