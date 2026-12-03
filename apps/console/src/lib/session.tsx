"use client";

import type { MeResponse } from "@mds/contracts";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { API_URL, api } from "./api";

type SessionState =
  { status: "loading" } | { status: "signedOut" } | { status: "error" } | { status: "ready"; me: MeResponse };

interface SessionValue {
  state: SessionState;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading" });

  const refresh = useCallback(async () => {
    try {
      // Ask for the session first: it answers 200 (null) when signed out, so no 401 noise in the browser console.
      const session = await fetch(`${API_URL}/v1/auth/get-session`, { credentials: "include" });
      if (session.ok && (await session.json()) === null) return setState({ status: "signedOut" });
      const { data, response } = await api.GET("/v1/me");
      if (response.status === 401) return setState({ status: "signedOut" });
      setState(data ? { status: "ready", me: data } : { status: "error" });
    } catch {
      setState({ status: "error" });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return <SessionContext.Provider value={{ state, refresh }}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}

/** Returns the signed-in user, redirecting to sign-in (with a return path) when there is no session. */
export function useRequiredMe(): MeResponse | null {
  const { state } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (state.status === "signedOut") {
      const next = encodeURIComponent(window.location.pathname + window.location.hash);
      router.replace(`/sign-in?next=${next}`);
    }
  }, [state.status, router]);
  return state.status === "ready" ? state.me : null;
}
