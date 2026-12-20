"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@mds/ui-web";
import type { DemoBoard, QueueGate } from "@mds/contracts";
import { api } from "@/lib/api";
import { useRequiredMe } from "@/lib/session";
import { startQrLoop } from "@/lib/qr-scanner";
import { t } from "@/lib/i18n";
export function DemoGate({ templeId }: { templeId: string }) {
  const me = useRequiredMe();
  return me?.memberships.some((m) => m.templeId === templeId && m.bookingMode === "DEMO") ? (
    <Gate key={templeId} templeId={templeId} />
  ) : null;
}
function Gate({ templeId }: { templeId: string }) {
  const [board, setBoard] = useState<DemoBoard | null>(null);
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [camera, setCamera] = useState(false);
  const [served, setServed] = useState<number | null>(null);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const { data } = await api.GET("/v1/temples/{templeId}/demo-queue", { params: { path: { templeId } } });
      if (!data) throw Error();
      if (seq.current === n) setBoard(data);
    } catch {
      if (seq.current === n) {
        setBoard(null);
        setError(true);
      }
    }
  }, [templeId]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 8000);
    return () => {
      seq.current++;
      clearInterval(timer);
    };
  }, [load]);
  const current = board?.called;
  useEffect(() => {
    if (!current || board?.paused) setCamera(false);
  }, [current, board?.paused]);
  const send = useCallback(
    async (body: QueueGate) => {
      setBusy(true);
      setError(false);
      setServed(null);
      try {
        const { data } = await api.POST("/v1/temples/{templeId}/demo-queue", {
          params: { path: { templeId }, header: { "Idempotency-Key": crypto.randomUUID() } },
          body,
        });
        if (!data) throw Error();
        if (body.action === "scan") setServed(current ?? null);
      } catch {
        setError(true);
      } finally {
        await load();
        setBusy(false);
      }
    },
    [current, load, templeId],
  );
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!camera || !el || !current || board?.paused) return;
    let closed = false,
      handled = false,
      stop: (() => void) | undefined,
      stream: MediaStream | undefined;
    async function start(node: HTMLVideoElement) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (closed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        node.srcObject = stream;
        await node.play();
        if (closed) return;
        stop = await startQrLoop(node, (value) => {
          if (handled || closed) return;
          handled = true;
          setCamera(false);
          const ticket = /^MDS-DEMO:([0-9a-f-]{36})$/i.exec(value)?.[1];
          if (ticket) void send({ action: "scan", ticket });
          else setError(true);
        });
        if (closed) stop();
      } catch {
        if (!closed) {
          setError(true);
          setCamera(false);
        }
      }
    }
    void start(el);
    return () => {
      closed = true;
      stop?.();
      stream?.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
    };
  }, [camera, current, board?.paused, send]);
  return (
    <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
      <p className="text-sm text-text-muted">{t("trip.queue.demo")}</p>
      <h1 className="mb-4 text-xl font-semibold">{t("trip.queue.title")}</h1>
      {error && <p role="alert">{t("trip.queue.error")}</p>}
      {served && (
        <p role="status">
          {t("trip.queue.served")} · D-{served}
        </p>
      )}
      {board && (
        <>
          <dl className="my-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              [t("trip.queue.waiting"), board.people],
              [t("trip.queue.done"), board.served],
              [
                t("trip.queue.avg"),
                board.meanWait === null ? "—" : board.meanWait + " " + t("trip.queue.min"),
              ],
              [t("trip.queue.missed"), board.missed],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-text-muted">{k}</dt>
                <dd className="text-2xl font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {board.paused ? (
            <p>{t("trip.queue.paused")}</p>
          ) : board.called ? (
            <div className="flex flex-wrap items-center gap-4">
              <strong className="text-xl">
                D-{board.called} · {t("trip.queue.pax")} {board.calledPax}
              </strong>
              <span>
                {board.deadline &&
                  new Date(board.deadline).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}{" "}
                IST
              </span>
              <Button
                disabled={busy}
                onClick={() => {
                  setError(false);
                  setCamera(!camera);
                }}
              >
                {t(camera ? "trip.queue.stop" : "trip.queue.scan")}
              </Button>
              {camera && <video className="w-full max-w-sm rounded-lg" ref={video} muted playsInline />}
            </div>
          ) : (
            <Button
              disabled={busy || !board.next}
              onClick={() => board.next && void send({ action: "call", number: board.next, day: board.day })}
            >
              {t("trip.queue.call")}
              {board.next ? " · D-" + board.next : ""}
            </Button>
          )}
          <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <h2 className="font-semibold">
              {t("trip.queue.waiting")} · {board.people}
            </h2>
            <Button
              disabled={busy}
              onClick={() => {
                setError(false);
                void load();
              }}
            >
              {t("ops.refresh")}
            </Button>
          </div>
          <ol className="divide-y divide-border">
            {board.line?.map((group) => (
              <li key={group.number} className="flex flex-wrap items-center gap-4 py-4">
                <strong className="text-lg">D-{group.number}</strong>
                <span>
                  {t("trip.queue.pax")} · {group.pax}
                </span>
                <time dateTime={group.joinedAt} className="ml-auto text-sm text-text-muted">
                  {new Date(group.joinedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} IST
                </time>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-text-muted">
            {t("trip.queue.updated")} ·{" "}
            {new Date(board.asOf).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} IST
          </p>
        </>
      )}
    </section>
  );
}
