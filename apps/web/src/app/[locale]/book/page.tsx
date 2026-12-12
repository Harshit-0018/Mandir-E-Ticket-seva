"use client";

import type { AgeBand, Hold, PublicSlot, WaitlistEntry } from "@mds/contracts";
import { formatRupees, type MessageKey } from "@mds/i18n";
import { Alert } from "@mds/ui-web";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { BookingSteps, PaxStepper } from "@/components/booking-steps";
import { useFamily } from "@/components/family-members";
import { api, problemText, useAccount } from "@/lib/client";
import { formatTime } from "@/lib/format";
import { loadCheckout, type RazorpayResponse } from "@/lib/razorpay";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";
import { ui } from "@/lib/ui";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const field = `${ui.field} aria-invalid:border-danger`;
const primary = `${ui.btnPrimary} min-h-14 px-8 text-lg`;
const secondary = ui.btnSecondary;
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
  /** Paid darshan (ADR-047): whether online payment is available right now (null = not known yet). */
  const [payEnabled, setPayEnabled] = useState<boolean | null>(null);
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

  const price = slot?.darshanType.pricePaise ?? 0;
  useEffect(() => {
    if (price <= 0) return;
    void api
      .GET("/v1/payments/options")
      .then(({ data }) => setPayEnabled(Boolean(data?.enabled)))
      .catch(() => setPayEnabled(false));
  }, [price]);

  /** Paid hold: Razorpay Checkout, then the server verifies the payment and makes the booking (ADR-047). */
  async function pay() {
    if (!hold) return;
    setBusy("confirm");
    setError(null);
    try {
      const attendees = people.map((p) => ({ displayName: p.displayName.trim(), ageBand: p.ageBand }));
      const { data: order, error: err } = await api.POST("/v1/payments/orders", {
        body: { holdId: hold.id, attendees },
      });
      if (!order) {
        if ((err as { code?: string } | undefined)?.code === "HOLD_EXPIRED") setLeft(0);
        setError(problemText(err, t("web.apiUnavailable")));
        setBusy(null);
        return;
      }
      setDeadline(new Date(order.holdExpiresAt).getTime());
      const Razorpay = await loadCheckout();
      const checkout = new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "Mandir Darshan Seva",
        description: `${order.description} (TEST)`,
        prefill: order.prefillEmail ? { email: order.prefillEmail } : {},
        theme: { color: "#B83D0B" },
        modal: { ondismiss: () => setBusy(null) },
        handler: (r: RazorpayResponse) => {
          void (async () => {
            const { data: result, error: vErr } = await api.POST("/v1/payments/verify", {
              body: {
                orderId: r.razorpay_order_id,
                paymentId: r.razorpay_payment_id,
                signature: r.razorpay_signature,
              },
            });
            if (result?.bookingRef) {
              storage()?.removeItem(HOLD_KEY);
              if (saveNew) await saveNewPeople();
              router.push(lp(`/bookings/${result.bookingRef}?new=1`));
              return;
            }
            setError(result ? t("book.paymentRefund") : problemText(vErr, t("web.apiUnavailable")));
            setBusy(null);
          })();
        },
      });
      checkout.on("payment.failed", () => setError(t("book.paymentFailed")));
      checkout.open();
    } catch {
      setError(t("web.apiUnavailable"));
      setBusy(null);
    }
  }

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
    if (hold.amountPaise > 0) return pay();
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
      {!waiting && !full && <BookingSteps current={hold && !expired ? 2 : 1} />}
      {slot.temple.bookingMode === "DEMO" && <Alert tone="info">{t("book.demoNotice")}</Alert>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:gap-12">
        <div className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1">
          <section
            aria-labelledby="slot-heading"
            className="flex flex-col gap-2 rounded-lg border border-border border-l-4 border-l-primary bg-surface p-6 sm:p-7"
          >
            <p className="eyebrow">{slot.temple.name}</p>
            <h2 id="slot-heading" className="text-3xl leading-tight">
              {slot.darshanType.name}
            </h2>
            <p className="text-lg font-medium">{when}</p>
            {slot.darshanType.description && (
              <p className="text-sm text-text-muted">{slot.darshanType.description}</p>
            )}
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-muted">
              <span>{t("avail.duration", { minutes: slot.darshanType.durationMinutes })}</span>
              {price > 0 && (
                <span className="font-semibold text-text">
                  {t("book.priceEach", { amount: formatRupees(price, locale) })}
                </span>
              )}
            </p>
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">
          {price > 0 && payEnabled === false && <Alert tone="info">{t("book.paymentsOff")}</Alert>}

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
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5 sm:p-6"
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
              className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6"
            >
              <h2 id="full-heading" className="text-lg font-semibold">
                {t("waitlist.fullTitle")}
              </h2>
              <p className="text-sm">{t("waitlist.howItWorks")}</p>
              <PaxStepper
                id="wait-pax"
                label={t("book.people")}
                value={pax}
                max={slot.darshanType.maxGroupSize}
                onChange={setPax}
              />
              <button type="submit" disabled={busy !== null} className={`${primary} self-start`}>
                {busy === "hold" ? t("waitlist.joining") : t("waitlist.join")}
              </button>
            </form>
          ) : !hold ? (
            <form
              onSubmit={takeHold}
              className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6"
            >
              <PaxStepper
                id="pax"
                label={t("book.people")}
                help={t("book.peopleHelp", { count: slot.darshanType.maxGroupSize })}
                value={pax}
                max={slot.darshanType.maxGroupSize}
                onChange={setPax}
              />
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
              <div
                role="timer"
                aria-live="off"
                className="flex flex-col gap-2 rounded-md border border-border bg-surface-muted p-4"
              >
                <p className="font-serif text-2xl tabular-nums">{t("book.heldFor", { time: mmss(left) })}</p>
                <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-surface">
                  <span
                    className="block h-full rounded-full bg-primary transition-[width] duration-1000"
                    style={{ width: `${Math.min(100, Math.max(0, (left / 600) * 100))}%` }}
                  />
                </span>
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
                  <div
                    key={i}
                    className="grid gap-3 rounded-lg border border-border bg-background p-4 sm:grid-cols-[2fr_1fr]"
                  >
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
              {hold.amountPaise > 0 && (
                <div className="flex flex-col gap-1 rounded-md border border-dashed border-border p-4">
                  <p className="text-lg font-semibold">
                    {t("book.total", { amount: formatRupees(hold.amountPaise, locale) })}
                  </p>
                  <p className="text-sm text-text-muted">{t("book.testPayment")}</p>
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={busy !== null || (hold.amountPaise > 0 && payEnabled !== true)}
                  className={primary}
                >
                  {busy === "confirm" && hold.amountPaise > 0
                    ? t("book.paying")
                    : hold.amountPaise > 0
                      ? t("book.pay", { amount: formatRupees(hold.amountPaise, locale) })
                      : t("book.confirm")}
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
      </div>
    </div>
  );
}

export default function BookPage() {
  const t = useT();
  return (
    <div className="container-page flex max-w-7xl flex-col gap-8 py-10 sm:py-14">
      <h1 className="display-title text-4xl leading-tight sm:text-5xl">{t("book.title")}</h1>
      <Suspense>
        <Book />
      </Suspense>
    </div>
  );
}
