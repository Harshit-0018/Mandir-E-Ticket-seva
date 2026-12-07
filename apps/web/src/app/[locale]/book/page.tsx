"use client";

import type { AgeBand, Hold, PublicSlot, WaitlistEntry } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert } from "@mds/ui-web";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useFamily } from "@/components/family-members";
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
  "min-h-12 w-full rounded-xl border-2 border-border bg-surface px-3 text-base text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60";
const primary =
  "min-h-12 rounded-xl bg-primary px-6 font-medium text-on-primary hover:brightness-95 disabled:opacity-60";
const secondary =
  "min-h-12 rounded-xl border-2 border-border bg-surface px-5 font-medium hover:bg-surface-muted disabled:opacity-60";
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
  /** Set when arriving from a waitlist offer email: the hold created for this devotee. */
  const offeredHoldId = params.get("hold");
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
  const [full, setFull] = useState(false);
  const [waiting, setWaiting] = useState<WaitlistEntry | null>(null);
  const [offerGone, setOfferGone] = useState(false);
  const family = useFamily(hold !== null);
  const [saveNew, setSaveNew] = useState(false);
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
      .then(({ data }) => {
        if (!data) return setSlotError(true);
        setSlot(data);
        setFull(data.state === "FULL");
      })
      .catch(() => setSlotError(true));
  }, [slotId, locale]);

  // Send signed-out visitors to sign in, then straight back here.
  useEffect(() => {
    if (account.status === "signed-out" && slotId) {
      const back = `/book?slot=${slotId}${offeredHoldId ? `&hold=${offeredHoldId}` : ""}`;
      router.replace(lp(`/sign-in?returnTo=${encodeURIComponent(back)}`));
    }
  }, [account.status, slotId, offeredHoldId, router]);

  // Arriving from a waitlist offer: take over the hold created for you.
  useEffect(() => {
    if (account.status !== "signed-in" || !slotId || !offeredHoldId) return;
    void api
      .GET("/v1/holds/{holdId}", { params: { path: { holdId: offeredHoldId } } })
      .then(({ data }) => {
        if (data?.status === "ACTIVE" && data.expiresInSeconds > 0 && data.slot.slotId === slotId)
          adoptHold(data);
        else setOfferGone(true);
      })
      .catch(() => setOfferGone(true));
  }, [account.status, slotId, offeredHoldId, adoptHold]);

  // Full slot: show the devotee's open waitlist entry for it, if any.
  useEffect(() => {
    if (account.status !== "signed-in" || !slotId || !full) return;
    void api.GET("/v1/me/waitlist").then(({ data }) => {
      const open = data?.items.find(
        (e) => e.slot.slotId === slotId && (e.status === "WAITING" || e.status === "OFFERED"),
      );
      if (open) setWaiting(open);
    });
  }, [account.status, slotId, full]);

  // Resume an active hold for this slot after a reload.
  useEffect(() => {
    if (account.status !== "signed-in" || !slotId || offeredHoldId) return;
    const saved = storage()?.getItem(HOLD_KEY);
    if (!saved) return;
    const { id, slotId: savedSlot } = JSON.parse(saved) as { id: string; slotId: string };
    if (savedSlot !== slotId) return;
    void api.GET("/v1/holds/{holdId}", { params: { path: { holdId: id } } }).then(({ data }) => {
      if (data?.status === "ACTIVE" && data.expiresInSeconds > 0) adoptHold(data);
      else storage()?.removeItem(HOLD_KEY);
    });
  }, [account.status, slotId, offeredHoldId, adoptHold]);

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
        if ((err as { code?: string } | undefined)?.code === "SLOT_FULL") setFull(true);
        else setError(problemText(err, t("web.apiUnavailable")));
      }
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(null);
    }
  }

  async function joinWaitlist(e: FormEvent) {
    e.preventDefault();
    if (!slot) return;
    setBusy("hold");
    setError(null);
    try {
      const { data, error: err } = await api.POST("/v1/waitlist", { body: { slotId: slot.slotId, pax } });
      if (data) setWaiting(data);
      else if ((err as { code?: string } | undefined)?.code === "SLOT_HAS_PLACES") setFull(false);
      else setError(problemText(err, t("web.apiUnavailable")));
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
        if (saveNew) await saveNewPeople();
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

  /** After a booking, adds the names that are not on the family list yet (best effort, never blocks). */
  async function saveNewPeople() {
    const known = new Set(family.items.map((f) => f.displayName.trim().toLowerCase()));
    const fresh = people.filter(
      (p) => p.displayName.trim() && !known.has(p.displayName.trim().toLowerCase()),
    );
    for (const p of fresh.slice(0, Math.max(0, family.max - family.items.length))) {
      await api
        .POST("/v1/me/attendees", { body: { displayName: p.displayName.trim(), ageBand: p.ageBand } })
        .catch(() => undefined);
    }
  }

  /** Puts a saved person into the first empty row, or takes them off again. */
  function toggleFamily(name: string, ageBand: AgeBand) {
    setPeople((xs) => {
      const at = xs.findIndex((x) => x.displayName.trim().toLowerCase() === name.toLowerCase());
      if (at >= 0) return xs.map((x, i) => (i === at ? { displayName: "", ageBand: "ADULT" } : x));
      const empty = xs.findIndex((x) => !x.displayName.trim());
      return empty < 0 ? xs : xs.map((x, i) => (i === empty ? { displayName: name, ageBand } : x));
    });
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
        className="rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6"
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

      {offerGone && !hold && <Alert tone="info">{t("waitlist.offerGone")}</Alert>}

      {!hold && waiting ? (
        <section
          aria-labelledby="waiting-heading"
          className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6"
        >
          <h2 id="waiting-heading" className="text-lg font-semibold">
            {t("waitlist.joinedTitle")}
          </h2>
          <p>
            {waiting.position !== null
              ? t("waitlist.position", { n: waiting.position })
              : t("waitlist.offeredCheckBookings")}
          </p>
          <p className="text-sm text-text-muted">{t("waitlist.howItWorks")}</p>
          <Link
            href={lp("/bookings")}
            className="self-start font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("waitlist.seeMine")}
          </Link>
        </section>
      ) : !hold && full ? (
        <form
          onSubmit={joinWaitlist}
          aria-labelledby="full-heading"
          className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6"
        >
          <h2 id="full-heading" className="text-lg font-semibold">
            {t("waitlist.fullTitle")}
          </h2>
          <p className="text-sm">{t("waitlist.howItWorks")}</p>
          <div className="flex max-w-xs flex-col gap-1">
            <label htmlFor="wait-pax" className="font-medium">
              {t("book.people")}
            </label>
            <select
              id="wait-pax"
              value={pax}
              onChange={(e) => setPax(Number(e.target.value))}
              className={field}
            >
              {Array.from({ length: slot.darshanType.maxGroupSize }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={busy !== null} className={`${primary} self-start`}>
            {busy === "hold" ? t("waitlist.joining") : t("waitlist.join")}
          </button>
        </form>
      ) : !hold ? (
        <form
          onSubmit={takeHold}
          className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6"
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
        <div className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6">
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
          className="flex flex-col gap-5 rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6"
        >
          <div role="timer" aria-live="off" className="rounded-md border border-warning/50 bg-warning/10 p-3">
            <p className="font-semibold tabular-nums">{t("book.heldFor", { time: mmss(left) })}</p>
            <p className="text-sm">{t("book.heldHelp")}</p>
          </div>
          <fieldset className="flex min-w-0 flex-col gap-4">
            <legend className="text-lg font-semibold">{t("book.attendees")}</legend>
            <p className="-mt-2 text-sm text-text-muted">{t("book.attendeesHelp")}</p>
            {family.items.length > 0 && (
              <div className="flex flex-col gap-2 rounded-md bg-surface-muted p-3">
                <p className="text-sm font-medium" id="family-pick">
                  {t("book.fromFamily")}
                </p>
                <p className="-mt-1 text-xs text-text-muted">{t("book.fromFamilyHelp")}</p>
                <ul className="flex flex-wrap gap-2" aria-labelledby="family-pick">
                  {family.items.map((f) => {
                    const picked = people.some(
                      (p) => p.displayName.trim().toLowerCase() === f.displayName.toLowerCase(),
                    );
                    const room = people.some((p) => !p.displayName.trim());
                    return (
                      <li key={f.id}>
                        <button
                          type="button"
                          aria-pressed={picked}
                          disabled={!picked && !room}
                          onClick={() => toggleFamily(f.displayName, f.ageBand)}
                          className={`min-h-11 rounded-full border px-4 text-sm font-medium transition-colors disabled:opacity-50 ${
                            picked
                              ? "border-primary bg-primary text-on-primary"
                              : "border-border bg-surface hover:bg-surface-muted"
                          }`}
                        >
                          {picked ? "✓ " : "+ "}
                          {f.displayName}
                          <span className="sr-only"> · {t(`book.age.${f.ageBand}` as MessageKey)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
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
            {family.loaded && (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={saveNew}
                  onChange={(e) => setSaveNew(e.target.checked)}
                  className="size-5 accent-primary"
                />
                {t("book.saveNew")}
              </label>
            )}
            <Link
              href={lp("/account#family")}
              className="self-start text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("book.manageFamily")}
            </Link>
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
      <h1 className="font-serif text-3xl font-bold sm:text-4xl">{t("book.title")}</h1>
      <Suspense>
        <Book />
      </Suspense>
    </div>
  );
}
