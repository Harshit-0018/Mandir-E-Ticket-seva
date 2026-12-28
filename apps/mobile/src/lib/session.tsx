import { reminderSession } from "./reminders";
import { createApiClient } from "@mds/api-client";
import type { MembershipSummary } from "@mds/contracts";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { API_URL } from "./config";
import { secrets } from "./storage";
import { AppState } from "react-native";
import { closePassSession, openPassSession } from "./pass-session";
import { googleInBrowser } from "./google";
import { disablePush } from "./push";

const TOKEN_KEY = "mds.session";

export type Session =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; email: string; name: string; memberships: MembershipSummary[] };

let token: string | null = null;

/** Typed API client. The session travels as a signed bearer token (ADR-036), never as a cookie. */
export const api = createApiClient({
  baseUrl: API_URL,
  credentials: "omit",
  fetch: (input, init) => {
    const request = new Request(input as RequestInfo, init);
    if (token) request.headers.set("authorization", `Bearer ${token}`);
    return fetch(request);
  },
});

async function authPost(path: string, body: unknown): Promise<Response> {
  return fetch(`${API_URL}/v1/auth${path}`, {
    method: "POST",
    credentials: "omit",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

interface SessionApi {
  session: Session;
  sendCode(email: string): Promise<number>;
  verify(email: string, otp: string): Promise<number>;
  /** "Continue with Google" (ADR-045): "ok", "cancelled" or "failed". */
  google(startUrl: string): Promise<"ok" | "cancelled" | "failed">;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const Ctx = createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: "loading" });

  const refresh = useCallback(async () => {
    if (!token) {
      reminderSession(false);
      return setSession({ status: "signed-out" });
    }
    const current = token;
    try {
      const { data, response } = await api.GET("/v1/me");
      if (current !== token) return;
      if (data) {
        reminderSession(true);
        setSession({
          status: "signed-in",
          email: data.email,
          name: data.name,
          memberships: data.memberships,
        });
      } else if (response.status >= 500 || response.status === 429) {
        throw Error("Session temporarily unavailable");
      } else if (response.status === 401) {
        reminderSession(false);
        token = null;
        setSession({ status: "signed-out" });
        await Promise.allSettled([secrets.remove(TOKEN_KEY), closePassSession()]);
      }
    } catch {
      if (current !== token) return;
      reminderSession(true);
      // Offline: keep the stored token; screens that need the network say so.
      setSession((s) =>
        s.status === "loading" ? { status: "signed-in", email: "", name: "", memberships: [] } : s,
      );
    }
  }, []);

  useEffect(() => {
    void secrets.get(TOKEN_KEY).then((saved) => {
      token = saved;
      if (saved) openPassSession();
      void refresh();
    });
  }, [refresh]);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active" && token) void refresh();
    });
    return () => listener.remove();
  }, [refresh]);

  async function install(issued: string) {
    await closePassSession();
    await secrets.set(TOKEN_KEY, issued);
    token = issued;
    openPassSession();
    await refresh();
  }

  const value = useMemo<SessionApi>(
    () => ({
      session,
      refresh,
      sendCode: async (email) =>
        (await authPost("/email-otp/send-verification-otp", { email, type: "sign-in" })).status,
      verify: async (email, otp) => {
        const res = await authPost("/sign-in/email-otp", { email, otp });
        const issued = res.headers.get("set-auth-token");
        if (res.ok && issued) {
          await install(issued);
        }
        return res.status;
      },
      google: async (startUrl) => {
        const r = await googleInBrowser(startUrl);
        if (!r.ok) return r.reason;
        const { data } = await api.POST("/v1/sign-in/google/mobile/exchange", {
          body: { code: r.code, verifier: r.verifier },
        });
        if (!data) return "failed";
        await install(data.token);
        return "ok";
      },
      signOut: async () => {
        reminderSession(false);
        // Stop notifications to this phone before the session goes away.
        await disablePush().catch(() => undefined);
        const revoke = authPost("/sign-out", {}).catch(() => undefined);
        reminderSession(false);
        token = null;
        setSession({ status: "signed-out" });
        await Promise.allSettled([secrets.remove(TOKEN_KEY), closePassSession(), revoke]);
      },
    }),
    [session, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession outside SessionProvider");
  return v;
}

/** Human-readable message from a problem+json error. */
export function problemText(err: unknown, fallback: string): string {
  const p = (err ?? {}) as { detail?: string; title?: string };
  return p.detail || p.title || fallback;
}

export function problemCode(err: unknown): string | undefined {
  return (err as { code?: string } | undefined)?.code;
}
