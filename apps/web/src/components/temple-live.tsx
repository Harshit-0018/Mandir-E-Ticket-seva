"use client";

import type { CurrentCrowd, TempleStatusNow } from "@mds/contracts";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { API_URL } from "@/lib/api";

export type Load<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };

export interface TempleLive {
  crowd: Load<CurrentCrowd>;
  status: Load<TempleStatusNow>;
  /** "live": server-sent events; "polling": once a minute (no EventSource, or the stream keeps failing). */
  mode: "live" | "polling";
  /** Ticks every 30 s so ages ("5 min ago") and staleness stay true between updates. */
  now: number;
}

const Ctx = createContext<TempleLive | null>(null);
const POLL_MS = 60_000;
/** After this many failed reconnects in a row, fall back to polling. */
const MAX_STREAM_ERRORS = 3;

async function getJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(`${API_URL}/v1/catalog/temples/${path}`, {
    signal,
    cache: "no-cache",
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

/**
 * One live connection per temple page (ADR-010): the stream sends the full current crowd and status on connect
 * and on every change, so a reconnect is always complete. Shared by the announcements, crowd and booking panels.
 */
export function TempleLiveProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [crowd, setCrowd] = useState<Load<CurrentCrowd>>({ status: "loading" });
  const [status, setStatus] = useState<Load<TempleStatusNow>>({ status: "loading" });
  const [mode, setMode] = useState<"live" | "polling">("live");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    let poll: ReturnType<typeof setInterval> | null = null;
    let es: EventSource | null = null;

    const fetchBoth = () => {
      getJson<CurrentCrowd>(`${slug}/crowd`, ctl.signal)
        .then((d) => setCrowd({ status: "ready", data: d }))
        .catch(
          () => !ctl.signal.aborted && setCrowd((c) => (c.status === "ready" ? c : { status: "error" })),
        );
      getJson<TempleStatusNow>(`${slug}/status`, ctl.signal)
        .then((d) => setStatus({ status: "ready", data: d }))
        .catch(
          () => !ctl.signal.aborted && setStatus((s) => (s.status === "ready" ? s : { status: "error" })),
        );
    };
    const startPolling = () => {
      setMode("polling");
      fetchBoth();
      poll = setInterval(fetchBoth, POLL_MS);
    };

    if (typeof EventSource === "undefined") {
      startPolling();
    } else {
      let errors = 0;
      es = new EventSource(`${API_URL}/v1/catalog/temples/${slug}/live`);
      es.addEventListener("crowd", (e) => {
        errors = 0;
        setCrowd({ status: "ready", data: JSON.parse((e as MessageEvent<string>).data) as CurrentCrowd });
      });
      es.addEventListener("status", (e) => {
        errors = 0;
        setStatus({ status: "ready", data: JSON.parse((e as MessageEvent<string>).data) as TempleStatusNow });
      });
      es.onerror = () => {
        errors += 1;
        // The browser reconnects by itself; give up on the stream only if it keeps failing.
        if (errors >= MAX_STREAM_ERRORS || es?.readyState === EventSource.CLOSED) {
          es?.close();
          es = null;
          startPolling();
        }
      };
    }
    return () => {
      ctl.abort();
      es?.close();
      if (poll) clearInterval(poll);
    };
  }, [slug]);

  return <Ctx.Provider value={{ crowd, status, mode, now }}>{children}</Ctx.Provider>;
}

export function useTempleLive(): TempleLive | null {
  return useContext(Ctx);
}
