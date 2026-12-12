"use client";

import { type JoinInterest, JoinInterest as Interests } from "@mds/contracts";
import { Alert } from "@mds/ui-web";
import Link from "next/link";
import { type FormEvent, useId, useState } from "react";
import { API_URL } from "@/lib/api";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";

const field =
  "min-h-12 w-full rounded-md border border-border bg-surface px-4 text-base text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";
const labelCls = "flex flex-col gap-1.5 font-medium";
const help = "text-sm font-normal text-text-muted";

/** "For temples" request form (ADR-046). Sends to the API; nothing is stored in the browser. */
export function JoinRequestForm() {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const id = useId();
  const [interests, setInterests] = useState<JoinInterest[]>(["BOOKING"]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (interests.length === 0) return setError(t("forTemples.error.interests"));
    const f = new FormData(e.currentTarget);
    const text = (name: string) => String(f.get(name) ?? "").trim();
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/v1/temple-requests`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          templeName: text("templeName"),
          city: text("city"),
          state: text("state"),
          contactName: text("contactName"),
          contactRole: text("contactRole"),
          email: text("email"),
          phone: text("phone") || null,
          interests,
          message: text("message") || null,
          locale,
          consent: f.get("consent") === "on",
          website: text("website"),
        }),
      });
      if (res.ok) setSent(true);
      else setError(res.status === 429 ? t("forTemples.error.tooMany") : t("forTemples.error.generic"));
    } catch {
      setError(t("forTemples.error.generic"));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col gap-2 rounded-lg bg-success/10 p-5">
        <p className="text-lg font-semibold">{t("forTemples.sent.title")}</p>
        <p>{t("forTemples.sent.body")}</p>
      </div>
    );
  }

  const toggle = (i: JoinInterest) =>
    setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate={false}>
      {error && <Alert tone="error">{error}</Alert>}
      <label className={labelCls}>
        {t("forTemples.field.templeName")}
        <input name="templeName" required maxLength={160} className={field} />
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={labelCls}>
          {t("forTemples.field.city")}
          <input name="city" required maxLength={80} className={field} autoComplete="address-level2" />
        </label>
        <label className={labelCls}>
          {t("forTemples.field.state")}
          <input name="state" required maxLength={80} className={field} autoComplete="address-level1" />
        </label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={labelCls}>
          {t("forTemples.field.contactName")}
          <input name="contactName" required maxLength={120} className={field} autoComplete="name" />
        </label>
        <label className={labelCls}>
          {t("forTemples.field.contactRole")}
          <input
            name="contactRole"
            required
            maxLength={120}
            className={field}
            aria-describedby={`${id}-role`}
            autoComplete="organization-title"
          />
          <span id={`${id}-role`} className={help}>
            {t("forTemples.field.contactRoleHelp")}
          </span>
        </label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={labelCls}>
          {t("forTemples.field.email")}
          <input name="email" type="email" required maxLength={254} className={field} autoComplete="email" />
        </label>
        <label className={labelCls}>
          {t("forTemples.field.phone")}
          <input
            name="phone"
            type="tel"
            maxLength={20}
            pattern="\+?[0-9 ()\-]{7,20}"
            className={field}
            autoComplete="tel"
          />
        </label>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">{t("forTemples.field.interests")}</legend>
        {Interests.options.map((i) => (
          <label key={i} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={interests.includes(i)}
              onChange={() => toggle(i)}
            />
            {t(`forTemples.interest.${i}`)}
          </label>
        ))}
      </fieldset>
      <label className={labelCls}>
        {t("forTemples.field.message")}
        <textarea
          name="message"
          rows={4}
          maxLength={2000}
          className={`${field} py-3`}
          aria-describedby={`${id}-msg`}
        />
        <span id={`${id}-msg`} className={help}>
          {t("forTemples.field.messageHelp")}
        </span>
      </label>
      {/* Honeypot for bots: hidden from people and screen readers. */}
      <div aria-hidden="true" className="hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="flex items-start gap-3">
        <input name="consent" type="checkbox" required className="mt-1 size-5 accent-primary" />
        <span>{t("forTemples.consent")}</span>
      </label>
      <p className="text-sm text-text-muted">
        {t("forTemples.privacyNote")}{" "}
        <Link href={lp("/privacy")} className="text-primary underline">
          {t("footer.privacy")}
        </Link>
        .
      </p>
      <div>
        <button
          type="submit"
          disabled={busy}
          className="min-h-12 rounded-md bg-primary px-6 font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
        >
          {t("forTemples.submit")}
        </button>
      </div>
    </form>
  );
}
