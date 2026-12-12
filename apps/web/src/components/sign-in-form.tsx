"use client";

import Link from "next/link";
import { Alert } from "@mds/ui-web";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useState } from "react";
import { API_URL } from "@/lib/api";
import { safeReturn, sendOtp, verifyOtp } from "@/lib/client";
import { splitLocale } from "@/lib/locale";
import { useLocalePath, useT } from "@/lib/i18n-client";
import { ui } from "@/lib/ui";
import { TempleMark } from "@/components/temple-mark";

const field = `${ui.field} aria-invalid:border-danger`;
const primary = `${ui.btnPrimary} w-full`;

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
  // Problems with the email or the code are shown under that field; Google problems at the top.
  const [fieldError, setFieldError] = useState<string | null>(null);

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
    setFieldError(null);
    const status = await sendOtp(email.trim()).catch(() => 0);
    setBusy(false);
    if (status === 200) setStep("code");
    else setFieldError(status === 429 ? t("signin.tooMany") : t("signin.failed"));
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldError(null);
    const status = await verifyOtp(email.trim(), code.trim()).catch(() => 0);
    setBusy(false);
    if (status === 200) {
      router.replace(lp(splitLocale(returnTo).path));
      router.refresh();
    } else
      setFieldError(
        status === 429
          ? t("signin.tooMany")
          : status === 400 || status === 401
            ? t("signin.badCode")
            : t("signin.failed"),
      );
  }

  const errorId = "signin-error";
  return (
    <div className="container-page grid gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start lg:gap-20">
      <div className="flex flex-col gap-5 lg:pt-6">
        <p className="eyebrow">{t("signin.eyebrow")}</p>
        <h1 className="display-title text-4xl leading-tight sm:text-5xl">{t("signin.title")}</h1>
        <p className="max-w-lg text-lg leading-relaxed text-text-muted">{t("signin.subtitle")}</p>
        <ul className="mt-2 hidden flex-col gap-4 border-t border-border pt-6 sm:flex">
          {(["signin.benefit1", "signin.benefit2", "signin.benefit3"] as const).map((k) => (
            <li key={k} className="flex items-start gap-3">
              <span aria-hidden="true" className="mt-2 h-px w-5 shrink-0 bg-accent" />
              <span>{t(k)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-6 sm:p-8">
        <span className="flex size-12 items-center justify-center rounded-full bg-surface-muted">
          <TempleMark size={26} />
        </span>
        {error && <Alert tone="error">{error}</Alert>}
        {google && step === "email" && (
          <>
            <button
              type="button"
              onClick={() => void continueWithGoogle()}
              disabled={busy}
              className={`${ui.btnSecondary} w-full`}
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
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className={ui.label}>
                {t("signin.email")}
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={fieldError ? errorId : "email-hint"}
                onChange={(e) => setEmail(e.target.value)}
                className={field}
              />
              {fieldError ? (
                <p id={errorId} role="alert" className="text-sm font-medium text-danger">
                  {fieldError}
                </p>
              ) : (
                <p id="email-hint" className={ui.hint}>
                  {t("signin.newHere")}
                </p>
              )}
            </div>
            <button type="submit" disabled={busy} className={primary}>
              {busy ? t("signin.sending") : t("signin.sendCode")}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="flex flex-col gap-4">
            <p role="status" className="rounded-md bg-surface-muted px-4 py-3 text-sm">
              {t("signin.codeSent", { email })}
            </p>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="code" className={ui.label}>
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
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={fieldError ? errorId : undefined}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className={`${field} text-center font-serif text-2xl tracking-[0.5em]`}
              />
              {fieldError && (
                <p id={errorId} role="alert" className="text-sm font-medium text-danger">
                  {fieldError}
                </p>
              )}
            </div>
            <button type="submit" disabled={busy} className={primary}>
              {busy ? t("signin.checking") : t("signin.verify")}
            </button>
            <div className="flex flex-wrap justify-between gap-x-4 text-sm">
              <button type="button" className={`${ui.link} min-h-11`} onClick={() => void send()}>
                {t("signin.resend")}
              </button>
              <button
                type="button"
                className={`${ui.link} min-h-11`}
                onClick={() => {
                  setStep("email");
                  setCode("");
                  setFieldError(null);
                }}
              >
                {t("signin.changeEmail")}
              </button>
            </div>
          </form>
        )}
        <p className="border-t border-border pt-4 text-sm text-text-muted">
          {t("signin.privacy")}{" "}
          <Link href={lp("/privacy")} className={ui.link}>
            {t("footer.privacy")}
          </Link>
        </p>
      </div>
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
