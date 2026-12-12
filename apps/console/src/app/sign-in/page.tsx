"use client";

import { Alert, Button, Card, TextField } from "@mds/ui-web";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { sendOtp, verifyOtp } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Only allow same-site relative return paths (prevents open redirects). */
function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get("next") ?? "/";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export default function SignInPage() {
  const router = useRouter();
  const { state, refresh } = useSession();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state.status === "ready") router.replace(safeNext());
  }, [state.status, router]);

  async function requestCode(e: FormEvent) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) return setError(t("signIn.invalidEmail"));
    setBusy(true);
    setError(null);
    try {
      const r = await sendOtp(clean);
      if (r.ok) {
        setEmail(clean);
        setStep("code");
      } else setError(r.status === 429 ? t("signIn.tooManyRequests") : t("common.genericError"));
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await verifyOtp(email, code.trim());
      if (r.ok) {
        await refresh();
        router.replace(safeNext());
      } else setError(r.status === 429 ? t("signIn.tooManyRequests") : t("signIn.invalidCode"));
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex flex-col items-center gap-2 text-center">
        <svg
          aria-hidden="true"
          width="40"
          height="40"
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-primary"
        >
          <path d="M16 3v3.5M10.5 28V15.5L16 7l5.5 8.5V28M5 28h22M13.5 28v-4.5a2.5 2.5 0 0 1 5 0V28" />
          <path d="M8 28v-6l2.5-3M24 28v-6l-2.5-3" />
        </svg>
        <p className="font-serif text-2xl">{t("common.productName")}</p>
        <p className="text-xs font-semibold tracking-[0.12em] text-text-muted uppercase">
          {t("common.console")}
        </p>
      </div>
      <Card className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl">{t("signIn.title")}</h1>
          <p className="text-sm text-text-muted">{t("signIn.subtitle")}</p>
        </div>

        {error && <Alert tone="error">{error}</Alert>}

        {step === "email" ? (
          <form onSubmit={requestCode} className="flex flex-col gap-4" noValidate>
            <TextField
              label={t("signIn.email")}
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" loading={busy}>
              {busy ? t("signIn.sending") : t("signIn.sendCode")}
            </Button>
          </form>
        ) : (
          <form onSubmit={submitCode} className="flex flex-col gap-4">
            <Alert tone="info">{t("signIn.codeSent", { email })}</Alert>
            <TextField
              label={t("signIn.code")}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="tracking-[0.4em]"
            />
            <Button type="submit" loading={busy} disabled={code.length !== 6}>
              {busy ? t("signIn.verifying") : t("signIn.verify")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setStep("email");
                setCode("");
                setError(null);
              }}
            >
              {t("signIn.useDifferentEmail")}
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}
