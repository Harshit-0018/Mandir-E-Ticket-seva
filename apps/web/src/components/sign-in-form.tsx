"use client";

import Link from "next/link";
import { Alert } from "@mds/ui-web";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useState } from "react";
import { API_URL } from "@/lib/api";
import { safeReturn, sendOtp, verifyOtp } from "@/lib/client";
import { splitLocale } from "@/lib/locale";
import { useLocalePath, useT } from "@/lib/i18n-client";

const field =
  "min-h-12 w-full rounded-xl border-2 border-border bg-surface px-4 text-base text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";
const primary =
  "min-h-12 rounded-xl bg-primary px-6 font-medium text-on-primary hover:brightness-95 disabled:opacity-60";

function SignIn({ google }: { google: boolean }) {
  const t = useT();
  const lp = useLocalePath();
  const router = useRouter();
  const params = useSearchParams();
  const returnTo = safeReturn(params.get("returnTo"));
  const googleFailed = params.has("error");
  // Better Auth appends its own `error=<code>` after ours ("google"); show it so failures can be diagnosed.
  const googleReason = params
    .getAll("error")
    .map((e) => e.trim())
    .find((e) => e && e !== "google" && /^[A-Za-z0-9_ -]{1,60}$/.test(e));
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    googleFailed
      ? `${t("signin.googleFailed")}${googleReason ? ` ${t("signin.googleReason", { code: googleReason })}` : ""}`
      : null,
  );

  /** Better Auth sends the browser to Google and back to `returnTo` (first-party cookie via /backend, ADR-038). */
  async function continueWithGoogle() {
    setBusy(true);
    setError(null);
    const origin = window.location.origin;
    try {
      const res = await fetch(`${API_URL}/v1/auth/sign-in/social`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          callbackURL: `${origin}${lp(splitLocale(returnTo).path)}`,
          errorCallbackURL: `${origin}${lp("/sign-in")}?error=google&returnTo=${encodeURIComponent(returnTo)}`,
        }),
      });
      const body = (await res.json().catch(() => null)) as { url?: string } | null;
      if (res.ok && body?.url) {
        window.location.assign(body.url);
        return;
      }
      setError(res.status === 429 ? t("signin.tooMany") : t("signin.googleFailed"));
    } catch {
      setError(t("signin.googleFailed"));
    }
    setBusy(false);
  }

  async function send(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    const status = await sendOtp(email.trim()).catch(() => 0);
    setBusy(false);
    if (status === 200) setStep("code");
    else setError(status === 429 ? t("signin.tooMany") : t("signin.failed"));
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const status = await verifyOtp(email.trim(), code.trim()).catch(() => 0);
    setBusy(false);
    if (status === 200) {
      router.replace(lp(splitLocale(returnTo).path));
      router.refresh();
    } else
      setError(
        status === 429
          ? t("signin.tooMany")
          : status === 400 || status === 401
            ? t("signin.badCode")
            : t("signin.failed"),
      );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-14 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold sm:text-4xl">{t("signin.title")}</h1>
        <p className="text-text-muted">{t("signin.subtitle")}</p>
      </header>
      {error && <Alert tone="error">{error}</Alert>}
      {google && step === "email" && (
        <>
          <button
            type="button"
            onClick={() => void continueWithGoogle()}
            disabled={busy}
            className="min-h-13 rounded-xl border-2 border-border bg-surface px-6 text-lg font-semibold text-text shadow-card hover:border-primary disabled:opacity-60"
          >
            {t("signin.google")}
          </button>
          <p className="flex items-center gap-3 text-sm text-text-muted" role="presentation">
            <span className="h-px flex-1 bg-border" />
            {t("signin.or")}
            <span className="h-px flex-1 bg-border" />
          </p>
        </>
      )}
      {step === "email" ? (
        <form onSubmit={send} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="email" className="font-medium">
              {t("signin.email")}
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
            />
          </div>
          <button type="submit" disabled={busy} className={primary}>
            {t("signin.sendCode")}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="flex flex-col gap-4">
          <p role="status">{t("signin.codeSent", { email })}</p>
          <div className="flex flex-col gap-1">
            <label htmlFor="code" className="font-medium">
              {t("signin.code")}
            </label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className={`${field} tracking-[0.4em]`}
            />
          </div>
          <button type="submit" disabled={busy} className={primary}>
            {t("signin.verify")}
          </button>
          <div className="flex flex-wrap gap-4 text-sm">
            <button
              type="button"
              className="min-h-11 font-medium text-primary underline-offset-4 hover:underline"
              onClick={() => void send()}
            >
              {t("signin.resend")}
            </button>
            <button
              type="button"
              className="min-h-11 font-medium text-primary underline-offset-4 hover:underline"
              onClick={() => {
                setStep("email");
                setCode("");
              }}
            >
              {t("signin.changeEmail")}
            </button>
          </div>
        </form>
      )}
      <p className="text-sm text-text-muted">
        {t("signin.privacy")}{" "}
        <Link href={lp("/privacy")} className="font-medium text-primary underline-offset-4 hover:underline">
          {t("footer.privacy")}
        </Link>
      </p>
    </div>
  );
}

export function SignInForm({ google }: { google: boolean }) {
  return (
    <Suspense>
      <SignIn google={google} />
    </Suspense>
  );
}
