"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import type { DemoBoard, QueueChange } from "@mds/contracts";
import { Button } from "@mds/ui-web";
import { api, useAccount } from "@/lib/client";
import { useLocalePath, useT } from "@/lib/i18n-client";

function Code({ value, label }: { value: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) void QRCode.toCanvas(ref.current, value, { width: 176, margin: 4 });
  }, [value]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className="mx-auto max-w-full rounded-lg border border-border"
    />
  );
}
export function DemoLine({ id, slug, pax }: { id: string; slug: string; pax: number }) {
  const account = useAccount(),
    lp = useLocalePath(),
    t = useT();
  const enabled = account.status === "signed-in";
  const [notify, setNotify] = useState(false);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported("Notification" in window && Notification.permission !== "denied");
  }, []);
  const [board, setBoard] = useState<DemoBoard | null>(null);
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const seq = ++generation.current;
    try {
      const { data } = await api.GET("/v1/me/demo-queue/{ref}", { params: { path: { ref: id } } });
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
      const { data } = await api.POST("/v1/me/demo-queue/{ref}", {
        params: { path: { ref: id }, header: { "Idempotency-Key": crypto.randomUUID() } },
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
  const wait = mine?.minutes ? mine.minutes + " " + t("trip.queue.min") : t("trip.queue.unknown");
  const sent = useRef("");
  useEffect(() => {
    if (!notify || !alert || !mine || !live) return;
    const key = mine.ticket + alert;
    if (sent.current === key) return;
    try {
      new Notification(t("trip.queue.title"), { body: alert });
      sent.current = key;
    } catch {
      setSupported(false);
      setNotify(false);
    }
  }, [notify, alert, mine, live, t]);
  return (
    <section
      id="demo-queue"
      aria-labelledby="demo-title"
      className="scroll-mt-24 rounded-xl border border-border bg-surface p-5 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">{t("trip.queue.demo")}</p>
          <h2 id="demo-title" className="mt-2 font-serif text-2xl sm:text-3xl">
            {t("trip.queue.title")}
          </h2>
        </div>
      </div>
      <p className="my-3 text-sm text-text-muted">{t("trip.queue.intro")}</p>
      {error && <p role="alert">{t("trip.queue.error")}</p>}
      {!board ? (
        error ? (
          <Button onClick={() => void load()}>{t("common.retry")}</Button>
        ) : (
          <div className="h-16 animate-pulse rounded-lg bg-surface-muted" />
        )
      ) : (
        <>
          {alert && (
            <p role="status" className="my-4 rounded-lg bg-accent-soft p-4 font-semibold text-primary">
              {alert}
            </p>
          )}
          {live ? (
            <div className="flex flex-wrap items-center gap-5 border-y border-border py-5">
              <div className="min-w-0 grow">
                <div className="flex flex-wrap items-center gap-3">
                  <strong className="font-serif text-4xl text-primary">D-{mine.number}</strong>
                  <span className="rounded-full bg-accent-soft px-3 py-1 text-sm">
                    {t("trip.queue.pax")} · {mine.pax}
                  </span>
                </div>
                {!called && !board.paused && (
                  <>
                    <dl className="my-4 grid grid-cols-2 gap-3">
                      {[
                        [t("trip.queue.ahead"), mine.ahead],
                        [t("trip.queue.estimate"), wait],
                      ].map(([key, v]) => (
                        <div key={key}>
                          <dt className="text-sm text-text-muted">{key}</dt>
                          <dd className="font-semibold">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    {mine.minutes !== null && (
                      <p>
                        {t("trip.queue.return")} ·{" "}
                        {fmt(Date.parse(board.asOf) + Math.max(0, mine.minutes - 5) * 60000)}
                      </p>
                    )}
                    <p className="text-sm text-text-muted">{t("trip.queue.basis")}</p>
                  </>
                )}
                <p className="mt-2 text-xs text-text-muted">
                  {t("trip.queue.updated")} · {fmt(board.asOf)}
                </p>
              </div>
              {called && !board.paused && (
                <Code label={t("trip.queue.scan")} value={"MDS-DEMO:" + mine.ticket} />
              )}
            </div>
          ) : (
            <>
              <p role="status" className="mb-3 font-semibold">
                {mine?.state === "SERVED"
                  ? t("trip.queue.served")
                  : mine?.state === "EXPIRED"
                    ? t("trip.queue.expired")
                    : t("trip.queue.waiting") + " · " + board.people}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  {t("trip.queue.pax")} · {pax}
                </span>
                <Button
                  disabled={busy || board.paused || mine?.state === "SERVED"}
                  onClick={() => void change({ action: "join" })}
                >
                  {t("trip.queue.join")}
                </Button>
              </div>
            </>
          )}
          {live && (
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <Link
                className="inline-flex min-h-12 items-center font-semibold text-primary underline"
                href={lp("/narad") + "?temple=" + slug + "&q=" + encodeURIComponent(t("trip.queue.prompt"))}
              >
                {t("trip.queue.help")}
              </Link>
              {supported && (
                <button
                  type="button"
                  aria-pressed={notify}
                  className="min-h-12 text-sm font-semibold text-primary"
                  onClick={async () => {
                    if (notify) setNotify(false);
                    else if ((await Notification.requestPermission()) === "granted") setNotify(true);
                    else setSupported(false);
                  }}
                >
                  {notify ? "✓ " : ""}
                  {t("trip.queue.alerts")}
                </button>
              )}
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void change({ action: "leave", ticket: mine.ticket })}
              >
                {t("trip.queue.leave")}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
