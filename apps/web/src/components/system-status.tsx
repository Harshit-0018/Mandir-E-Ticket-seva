"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type State =
  { kind: "loading" } | { kind: "ready" } | { kind: "degraded"; down: string[] } | { kind: "unreachable" };

/** Shows real API readiness. Development-build aid; removed when R1 pages ship. */
export function SystemStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    api
      .GET("/v1/health/ready")
      .then(({ data, error, response }) => {
        if (cancelled) return;
        const body = data ?? error;
        if (response.ok && body?.status === "ready") return setState({ kind: "ready" });
        if (body?.checks) {
          const down = Object.entries(body.checks)
            .filter(([, v]) => v === "down")
            .map(([k]) => k);
          return setState({ kind: "degraded", down });
        }
        setState({ kind: "unreachable" });
      })
      .catch(() => !cancelled && setState({ kind: "unreachable" }));
    return () => {
      cancelled = true;
    };
  }, []);

  const view = {
    loading: { dot: "bg-text-muted", text: "Checking platform services…" },
    ready: { dot: "bg-success", text: "Platform services are running" },
    degraded: {
      dot: "bg-warning",
      text: `Some services are unavailable${state.kind === "degraded" ? `: ${state.down.join(", ")}` : ""}`,
    },
    unreachable: { dot: "bg-danger", text: "The platform API cannot be reached" },
  }[state.kind];

  return (
    <p role="status" aria-live="polite" className="flex items-center gap-3 text-sm text-text-muted">
      <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-full ${view.dot}`} />
      {view.text}
    </p>
  );
}
