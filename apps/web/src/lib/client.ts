"use client";

import { createApiClient } from "@mds/api-client";
import { useEffect, useState } from "react";
import { API_URL } from "./api";

/** Typed API client for the browser; sends the session cookie. */
export const api = createApiClient({ baseUrl: API_URL });

export type Account =
  { status: "loading" } | { status: "signed-out" } | { status: "signed-in"; email: string };

/** Current devotee account, from the API session. Re-checked whenever `refreshKey` changes. */
export function useAccount(refreshKey?: string): Account {
  const [account, setAccount] = useState<Account>({ status: "loading" });
  useEffect(() => {
    let live = true;
    // get-session answers 200 with null when signed out, so signed-out visitors see no error in the console.
    fetch(`${API_URL}/v1/auth/get-session`, { credentials: "include" })
      .then((res) => (res.ok ? (res.json() as Promise<{ user?: { email?: string } } | null>) : null))
      .then((session) => {
        if (!live) return;
        const email = session?.user?.email;
        setAccount(email ? { status: "signed-in", email } : { status: "signed-out" });
      })
      .catch(() => live && setAccount({ status: "signed-out" }));
    return () => {
      live = false;
    };
  }, [refreshKey]);
  return account;
}

async function authPost(path: string, body: unknown): Promise<number> {
  const res = await fetch(`${API_URL}/v1/auth${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.status;
}

export const sendOtp = (email: string) =>
  authPost("/email-otp/send-verification-otp", { email, type: "sign-in" });
export const verifyOtp = (email: string, otp: string) => authPost("/sign-in/email-otp", { email, otp });
export const signOut = () => authPost("/sign-out", {});

/** Only same-site paths are accepted as return targets (no open redirects). */
export function safeReturn(raw: string | null): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\") ? raw : "/bookings";
}

/** Human-readable message from a problem+json error. */
export function problemText(err: unknown, fallback: string): string {
  const p = (err ?? {}) as { detail?: string; title?: string };
  return p.detail || p.title || fallback;
}
