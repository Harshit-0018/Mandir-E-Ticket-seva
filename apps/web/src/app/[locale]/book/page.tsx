"use client";

import type { AgeBand, Hold, PublicSlot } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert } from "@mds/ui-web";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { api, problemText, useAccount } from "@/lib/client";
import { formatTime } from "@/lib/format";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const field =
  "min-h-12 w-full rounded-md border border-border bg-surface px-3 text-base text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60";
const primary =
  "min-h-12 rounded-md bg-primary px-6 font-medium text-on-primary hover:brightness-95 disabled:opacity-60";
const secondary =
  "min-h-12 rounded-md border border-border bg-surface px-5 font-medium hover:bg-surface-muted disabled:opacity-60";
const HOLD_KEY = "mds.hold";

/** One idempotency key per intended action: reused if the same submission is retried, renewed after success. */
function useActionKey() {
  const ref = useRef<string | null>(null);
  return {
    get: () => (ref.current ??= crypto.randomUUID()),
    reset: () => {
      ref.current = null;
    },
  };
}

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Book() {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const params = useSearchParams();
  const router = useRouter();
  const slotId = params.get("slot");
  const account = useAccount();

  const [slot, setSlot] = useState<PublicSlot | null>(null);
  const [slotError, setSlotError] = useState(false);
  const [pax, setPax] = useState(1);
  const [hold, setHold] = useState<Hold | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [left, setLeft] = useState<number>(0);
  const [people, setPeople] = useState<{ displayName: string; ageBand: AgeBand }[]>([]);
  const [busy, setBusy] = useState<"hold" | "confirm" | "release" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const holdKey = useActionKey();
  const confirmKey = useActionKey();

  const adoptHold = useCallback((h: Hold) => {
    setHold(h);
    setDeadline(Date.now() + h.expiresInSeconds * 1000);
    setLeft(h.expiresInSeconds);
    setPeople((prev) =>
      Array.from({ length: h.pax }, (_, i) => prev[i] ?? { displayName: "", ageBand: "ADULT" as AgeBand }),
    );
    storage()?.setItem(HOLD_KEY, JSON.stringify({ id: h.id, slotId: h.slot.slotId }));
  }, []);

  // Slot details (public).
  useEffect(() => {
    if (!slotId) return;
    api
      .GET("/v1/catalog/slots/{slotId}", { params: { path: { slotId }, query: { locale } } })
      .then(({ data }) => (data ? setSlot(data) : setSlotError(true)))
      .catch(() => setSlotError(true));
  }, [slotId, locale]);

  // Send signed-out visitors to sign in, then straight back here.
  useEffect(() => {
    if (account.status === "signed-out" && slotId) {
      router.replace(lp(`/sign-in?returnTo=${encodeURIComponent(`/book?slot=${slotId}`)}`));
    }
  }, [account.status, slotId, router]);

  // Resume an active hold for this slot after a reload.
  useEffect(() => {
    if (account.status !== "signed-in" || !slotId) return;
    const saved = storage()?.getItem(HOLD_KEY);
    if (!saved) return;
    const { id, slotId: savedSlot } = JSON.parse(saved) as { id: string; slotId: string };
    if (savedSlot !== slotId) return;
    void api.GET("/v1/holds/{holdId}", { params: { path: { holdId: id } } }).then(({ data }) => {
      if (data?.status === "ACTIVE" && data.expiresInSeconds > 0) adoptHold(data);
      else storage()?.removeItem(HOLD_KEY);
    });
  }, [account.status, slotId, adoptHold]);

  // Countdown.
  useEffect(() => {
    if (!deadline) return;
    const tick = () => setLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  const expired = hold !== null && left === 0;

  async function takeHold(e?: FormEvent) {
    e?.preventDefault();
    if (!slot) return;
    setBusy("hold");
    setError(null);
    try {
      const { data, error: err } = await api.POST("/v1/holds", {
        params: { header: { "Idempotency-Key": holdKey.get() } },
        body: { slotId: slot.slotId, pax },
      });
      if (data) {
        holdKey.reset();
        confirmKey.reset();
        adoptHold(data);
      } else {
        holdKey.reset();
        setError(problemText(err, t("web.apiUnavailable")));
      }
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(null);
    }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (!hold) return;
    setBusy("confirm");
    setError(null);
    try {
      const { data, error: err } = await api.POST("/v1/bookings", {
        params: { header: { "Idempotency-Key": confirmKey.get() } },
        body: {
          holdId: hold.id,
          attendees: people.map((p) => ({ displayName: p.displayName.trim(), ageBand: p.ageBand })),
        },
      });
      if (data) {
        storage()?.removeItem(HOLD_KEY);
        router.push(lp(`/bookings/${data.ref}?new=1`));
        return;
      }
      if ((err as { code?: string } | undefined)?.code !== "VALIDATION_FAILED") confirmKey.reset();
      if ((err as { code?: string } | undefined)?.code === "HOLD_EXPIRED") setLeft(0);
      setError(problemText(err, t("web.apiUnavailable")));
    } catch {
      setError(t("web.apiUnavailable")); // same key is reused on retry: safe
    } finally {
      setBusy(null);
    }
  }

  async function release() {
    if (!hold) return;
    setBusy("release");
    await api.DELETE("/v1/holds/{holdId}", { params: { path: { holdId: hold.id } } }).catch(() => undefined);
    storage()?.removeItem(HOLD_KEY);
    setBusy(null);
    router.push(lp(slot ? `/temples/${slot.temple.slug}` : "/temples"));
  }

  if (!slotId || slotError) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="error">{t("book.slotGone")}</Alert>
        <Link href={lp("/temples")} className="font-medium text-primary underline-offset-4 hover:underline">
          {t("web.navTemples")}
        </Link>
      </div>
    );
  }
  if (!slot || account.status !== "signed-in")
    return <p className="text-text-muted">{t("bookings.loading")}</p>;

  const when = t("book.when", {
    date: dateFmt.format(new Date(`${slot.localDate}T00:00:00Z`)),
    start: formatTime(slot.localStart),
    end: formatTime(slot.localEnd === "24:00" ? "00:00" : slot.localEnd),
  });

  return (
    <div className="flex flex-col gap-6">
      {slot.temple.bookingMode === "DEMO" && <Alert tone="info">{t("book.demoNotice")}</Alert>}

      <section
        aria-labelledby="slot-heading"
        className="rounded-lg border border-border bg-surface p-5 sm:p-6"
      >
        <p className="text-sm text-text-muted">{slot.temple.name}</p>
        <h2 id="slot-heading" className="text-xl font-semibold">
          {slot.darshanType.name}
        </h2>
        <p className="mt-1">{when}</p>
        {slot.darshanType.description && <p className="mt-2 text-sm">{slot.darshanType.description}</p>}
        <p className="mt-2 text-sm text-text-muted">
          {t("avail.duration", { minutes: slot.darshanType.durationMinutes })}
        </p>
      </section>

      {error && (
        <Alert tone="error">
          {error}{" "}
          <Link href={lp(`/temples/${slot.temple.slug}`)} className="font-medium underline">
            {t("book.chooseAnother")}
          </Link>
        </Alert>
      )}

      {!hold ? (
        <form
          onSubmit={takeHold}
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex max-w-xs flex-col gap-1">
            <label htmlFor="pax" className="font-medium">
              {t("book.people")}
            </label>
            <select
              id="pax"
              value={pax}
              onChange={(e) => setPax(Number(e.target.value))}
              className={field}
              aria-describedby="pax-help"
            >
              {Array.from({ length: slot.darshanType.maxGroupSize }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <p id="pax-help" className="text-sm text-text-muted">
              {t("book.peopleHelp", { count: slot.darshanType.maxGroupSize })}
            </p>
          </div>
          <button type="submit" disabled={busy !== null} className={`${primary} self-start`}>
            {busy === "hold" ? t("book.holding") : t("book.hold")}
          </button>
        </form>
      ) : expired ? (
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
          <Alert tone="info">{t("book.expired")}</Alert>
          <button
            type="button"
            className={`${primary} self-start`}
            disabled={busy !== null}
            onClick={() => {
              setHold(null);
              setDeadline(null);
              void takeHold();
            }}
          >
            {t("book.tryAgain")}
          </button>
        </div>
      ) : (
        <form
          onSubmit={confirm}
          className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
          <div role="timer" aria-live="off" className="rounded-md border border-warning/50 bg-warning/10 p-3">
            <p className="font-semibold tabular-nums">{t("book.heldFor", { time: mmss(left) })}</p>
            <p className="text-sm">{t("book.heldHelp")}</p>
          </div>
          <fieldset className="flex min-w-0 flex-col gap-4">
            <legend className="text-lg font-semibold">{t("book.attendees")}</legend>
            <p className="-mt-2 text-sm text-text-muted">{t("book.attendeesHelp")}</p>
            {people.map((p, i) => (
              <div key={i} className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[2fr_1fr]">
                <div className="flex flex-col gap-1">
                  <label htmlFor={`name-${i}`} className="text-sm font-medium">
                    {t("book.attendee", { n: i + 1 })}: {t("book.name")}
                  </label>
                  <input
                    id={`name-${i}`}
                    required
                    maxLength={80}
                    autoComplete={i === 0 ? "name" : "off"}
                    value={p.displayName}
                    onChange={(e) =>
                      setPeople((xs) =>
                        xs.map((x, j) => (j === i ? { ...x, displayName: e.target.value } : x)),
                      )
                    }
                    className={field}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor={`age-${i}`} className="text-sm font-medium">
                    {t("book.attendee", { n: i + 1 })}: {t("book.ageBand")}
                  </label>
                  <select
                    id={`age-${i}`}
                    value={p.ageBand}
                    onChange={(e) =>
                      setPeople((xs) =>
                        xs.map((x, j) => (j === i ? { ...x, ageBand: e.target.value as AgeBand } : x)),
                      )
                    }
                    className={field}
                  >
                    {(["ADULT", "SENIOR", "CHILD"] as const).map((a) => (
                      <option key={a} value={a}>
                        {t(`book.age.${a}` as MessageKey)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy !== null} className={primary}>
              {t("book.confirm")}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              className={secondary}
              onClick={() => void release()}
            >
              {t("book.release")}
            </button>
          </div>
        </form>
      )}

      <Link
        href={lp(`/temples/${slot.temple.slug}`)}
        className="self-start font-medium text-primary underline-offset-4 hover:underline"
      >
        ← {t("book.backToTemple", { temple: slot.temple.name })}
      </Link>
    </div>
  );
}

export default function BookPage() {
  const t = useT();
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="font-serif text-3xl">{t("book.title")}</h1>
      <Suspense>
        <Book />
      </Suspense>
    </div>
  );
}
