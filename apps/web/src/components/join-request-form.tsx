"use client";

import { JoinRequestBody, type JoinInterest, JoinInterest as Interests } from "@mds/contracts";
import { Alert } from "@mds/ui-web";
import Link from "next/link";
import { type FormEvent, useId, useRef, useState } from "react";
import { API_URL } from "@/lib/api";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";

const field =
  "min-h-12 w-full rounded-md border border-border bg-surface px-4 text-base text-text aria-invalid:border-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";
const labelCls = "flex flex-col gap-1.5 font-medium";
const help = "text-sm font-normal text-text-muted";

/** "For temples" request form (ADR-046). Sends to the API; nothing is stored in the browser. */
export function JoinRequestForm() {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const id = useId();
  const [interests, setInterests] = useState<JoinInterest[]>([]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState(0);
  const [temple, setTemple] = useState({ templeName: "", city: "", state: "" });
  const [person, setPerson] = useState({
    contactName: "",
    contactRole: "",
    email: "",
    phone: "",
    message: "",
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  const stages = ["temple", "contact", "review"] as const;
  function go(to: number) {
    setError(null);
    setStep(to);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.closest("#join")?.scrollIntoView({ block: "start" });
    });
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    setError(null);
    const form = e.currentTarget;
    const f = new FormData(form);
    const text = (name: string) => String(f.get(name) ?? "").trim();
    const invalid = (key: string) => {
      const input = form.elements.namedItem(key);
      if (input instanceof HTMLElement) {
        input.setAttribute("aria-invalid", "true");
        input.focus();
        input.addEventListener("input", () => input.removeAttribute("aria-invalid"), { once: true });
      }
      setError(t("forTemples.join.invalid"));
    };
    if (step === 0) {
      const data = { templeName: text("templeName"), city: text("city"), state: text("state") };
      for (const key of ["templeName", "city", "state"] as const)
        if (!JoinRequestBody.shape[key].safeParse(data[key]).success) return invalid(key);
      if (!interests.length) {
        form.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();
        return setError(t("forTemples.error.interests"));
      }
      setTemple(data);
      go(1);
      return;
    }
    if (step === 1) {
      const data = {
        contactName: text("contactName"),
        contactRole: text("contactRole"),
        email: text("email"),
        phone: text("phone"),
        message: text("message"),
      };
      for (const key of ["contactName", "contactRole", "email", "phone", "message"] as const)
        if (!JoinRequestBody.shape[key].safeParse(data[key] || null).success) return invalid(key);
      setPerson(data);
      go(2);
      return;
    }
    const body = JoinRequestBody.safeParse({
      ...temple,
      ...person,
      phone: person.phone || null,
      message: person.message || null,
      interests,
      locale,
      consent: f.get("consent") === "on",
      website: text("website"),
    });
    if (!body.success) return setError(t("forTemples.error.generic"));
    lock.current = true;
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/v1/temple-requests`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body.data),
      });
      if (res.status === 202) {
        setSent(true);
        setPerson({ contactName: "", contactRole: "", email: "", phone: "", message: "" });
        requestAnimationFrame(() => heading.current?.focus());
      } else setError(res.status === 429 ? t("forTemples.join.limit") : t("forTemples.error.generic"));
    } catch {
      setError(t("forTemples.error.generic"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const toggle = (i: JoinInterest) => {
    setError(null);
    setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));
  };
  const goals = (
    <ul className="flex flex-wrap gap-2">
      {interests.map((i) => (
        <li key={i} className="rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
          {t(`forTemples.interest.${i}`)}
        </li>
      ))}
    </ul>
  );
  const action =
    "min-h-12 rounded-md border border-border px-4 font-semibold text-primary hover:bg-surface-muted";
  if (sent)
    return (
      <div role="status" className="flex flex-col gap-4 border-t border-border pt-5">
        <h3 ref={heading} tabIndex={-1} className="scroll-mt-32 text-lg font-semibold text-success">
          {t("forTemples.sent.title")}
        </h3>
        <p>{t("forTemples.sent.body")}</p>
        <h4 className="font-semibold">{t("forTemples.join.goals")}</h4>
        <ul className="divide-y divide-border">
          {interests.map((i) => (
            <li key={i} className="py-3">
              <p className="font-semibold text-primary">{t(`forTemples.interest.${i}`)}</p>
              <p className="mt-1 leading-relaxed">{t(`forTemples.join.plan.${i}`)}</p>
            </li>
          ))}
        </ul>
        <p className="rounded-lg bg-surface-muted p-4 leading-relaxed">{t("forTemples.join.prepare")}</p>
        <a
          className="inline-flex min-h-12 items-center font-semibold text-primary underline underline-offset-4"
          href="#demo"
        >
          {t("forTemples.demo.open")}
        </a>
      </div>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <ol className="grid grid-cols-3 gap-2">
        {stages.map((key, i) => (
          <li
            key={key}
            aria-current={i === step ? "step" : undefined}
            className={
              "border-t-4 pt-3 text-sm font-semibold [overflow-wrap:anywhere] " +
              (i <= step ? "border-primary text-primary" : "border-border text-text-muted")
            }
          >
            <span aria-hidden="true">{i < step ? "\u2713" : i + 1} </span>
            {t(`forTemples.join.${key}`)}
          </li>
        ))}
      </ol>
      <h3 className="sr-only" ref={heading} tabIndex={-1}>
        {t(`forTemples.join.${stages[step]!}`)}
      </h3>
      <fieldset
        hidden={step !== 0}
        disabled={step !== 0}
        className={step === 0 ? "flex min-w-0 flex-col gap-5" : "hidden"}
      >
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

        <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2">
          <legend className="mb-1 font-medium">{t("forTemples.field.interests")}</legend>
          {Interests.options.map((i) => (
            <label
              key={i}
              className={
                "flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border p-3 font-medium " +
                (interests.includes(i)
                  ? "border-primary bg-primary/5"
                  : "border-border hover:bg-surface-muted")
              }
            >
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={interests.includes(i)}
                onChange={() => toggle(i)}
              />
              {t(`forTemples.interest.${i}`)}
            </label>
          ))}
        </fieldset>
      </fieldset>
      <fieldset
        hidden={step !== 1}
        disabled={step !== 1}
        className={step === 1 ? "flex min-w-0 flex-col gap-5" : "hidden"}
      >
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
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              className={field}
              autoComplete="email"
            />
          </label>
          <label className={labelCls}>
            {t("forTemples.field.phone")}
            <input
              name="phone"
              type="tel"
              maxLength={20}
              pattern="\+?[0-9 \(\)\-]{7,20}"
              className={field}
              autoComplete="tel"
            />
          </label>
        </div>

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
      </fieldset>
      {/* Honeypot for bots: hidden from people and screen readers. */}
      <div aria-hidden="true" className="hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {step === 2 && (
        <>
          <div className="flex flex-col gap-3 rounded-lg border border-border p-4 [overflow-wrap:anywhere]">
            <h4 className="font-serif text-2xl">{temple.templeName}</h4>
            <p>
              {temple.city}, {temple.state}
            </p>
            {goals}
            <button type="button" disabled={busy} className={action + " self-start"} onClick={() => go(0)}>
              {t("forTemples.join.editTemple")}
            </button>
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-border p-4 [overflow-wrap:anywhere]">
            <h4 className="font-semibold">
              {person.contactName} &middot; {person.contactRole}
            </h4>
            <p>
              {person.email.slice(0, 1)}***@{person.email.split("@")[1]}
              {person.phone && " / ***" + person.phone.replace(/\D/g, "").slice(-2)}
            </p>
            {person.message && (
              <p className="whitespace-pre-wrap text-sm text-text-muted">{person.message}</p>
            )}
            <button type="button" disabled={busy} className={action + " self-start"} onClick={() => go(1)}>
              {t("forTemples.join.editContact")}
            </button>
          </div>
          <p className="rounded-md bg-surface-muted p-4 text-sm">{t("forTemples.join.permission")}</p>
          <label className="flex items-start gap-3">
            <input
              name="consent"
              disabled={busy}
              type="checkbox"
              required
              className="mt-1 size-5 accent-primary"
            />
            <span>{t("forTemples.consent")}</span>
          </label>
          <p className="text-sm text-text-muted">
            {t("forTemples.privacyNote")}{" "}
            <Link href={lp("/privacy")} className="text-primary underline">
              {t("footer.privacy")}
            </Link>
            .
          </p>
        </>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
        {step === 1 && (
          <button type="button" className={action} onClick={() => go(0)}>
            {t("forTemples.join.back")}
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className="min-h-12 rounded-md bg-primary px-6 py-3 font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
        >
          {busy
            ? t("forTemples.join.sending")
            : step === 0
              ? t("forTemples.join.next")
              : step === 1
                ? t("forTemples.join.check")
                : t("forTemples.submit")}
        </button>
      </div>
    </form>
  );
}
