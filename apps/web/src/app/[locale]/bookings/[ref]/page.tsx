"use client";
import { showDemoQueue } from "@mds/contracts";
import { DemoLine } from "@/components/demo-line";

import type { Booking, BookingPayment } from "@mds/contracts";
import { formatRupees, type MessageKey } from "@mds/i18n";
import { Alert } from "@mds/ui-web";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { bookingWhen, peopleLabel, untilText } from "@/components/booking-card";
import { BookingSteps } from "@/components/booking-steps";
import { EntryPass } from "@/components/entry-pass";
import { api, problemText, useAccount } from "@/lib/client";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";
import { ui } from "@/lib/ui";

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function BookingDetail() {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const { ref } = useParams<{ ref: string }>();
  const isNew = useSearchParams().get("new") === "1";
  const account = useAccount();
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [payment, setPayment] = useState<BookingPayment | null>(null);
  const [missing, setMissing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const cancelKey = useRef<string | null>(null);

  useEffect(() => {
    if (account.status === "signed-out")
      router.replace(lp(`/sign-in?returnTo=${encodeURIComponent(`/bookings/${ref}`)}`));
    if (account.status !== "signed-in") return;
    api
      .GET("/v1/bookings/{ref}", { params: { path: { ref } } })
      .then(({ data }) => (data ? setBooking(data) : setMissing(true)))
      .catch(() => setMissing(true));
  }, [account.status, ref, router]);

  // Paid darshan (ADR-047): what was paid, and any refund. Re-read after a cancellation.
  const paidAmount = booking?.amountPaise ?? 0;
  const bookingStatus = booking?.status;
  useEffect(() => {
    if (paidAmount <= 0) return;
    void api
      .GET("/v1/bookings/{ref}/payment", { params: { path: { ref } } })
      .then(({ data }) => setPayment(data ?? null))
      .catch(() => undefined);
  }, [paidAmount, bookingStatus, ref]);

  async function cancel() {
    setBusy(true);
    setError(null);
    cancelKey.current ??= crypto.randomUUID();
    try {
      const { data, error: err } = await api.POST("/v1/bookings/{ref}/cancel", {
        params: { path: { ref }, header: { "Idempotency-Key": cancelKey.current } },
        body: {},
      });
      if (data) {
        setBooking(data);
        setAsking(false);
        setNotice(t("bookings.cancelled"));
      } else {
        cancelKey.current = null;
        setError(problemText(err, t("web.apiUnavailable")));
      }
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  if (missing) return <Alert tone="error">{t("bookings.notFound")}</Alert>;
  if (!booking) return <p className="text-text-muted">{t("bookings.loading")}</p>;
  const b = booking;

  return (
    <>
      {isNew && b.status === "CONFIRMED" && <BookingSteps current={3} />}
      <h1 className="display-title text-4xl leading-tight sm:text-5xl">
        {t("bookings.detailTitle", { ref: b.ref })}
      </h1>
      {isNew && b.status === "CONFIRMED" && !notice && (
        <Alert tone="success">{t("bookings.confirmedNotice")}</Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}
      {b.slot.temple.bookingMode === "DEMO" && <Alert tone="info">{t("book.demoNotice")}</Alert>}

      {showDemoQueue(b) && <DemoLine key={b.ref} id={b.ref} pax={b.pax} slug={b.slot.temple.slug} />}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <section
          aria-labelledby="booking-heading"
          className="overflow-hidden rounded-lg border border-border bg-surface"
        >
          <div className="flex flex-col gap-2 bg-primary p-6 text-on-primary sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm bg-surface px-2 py-0.5 text-sm font-semibold text-text">
                {t(`bookings.status.${b.status}` as MessageKey)}
              </span>
              {b.status === "CONFIRMED" && untilText(t, b.slot.startsAt, Date.now()) && (
                <span className="rounded-sm bg-accent px-2 py-0.5 text-sm font-semibold text-on-accent">
                  {t("bookings.startsIn", { time: untilText(t, b.slot.startsAt, Date.now()) ?? "" })}
                </span>
              )}
            </div>
            <p className="text-sm font-semibold tracking-[0.1em] text-on-primary/85 uppercase">
              {b.slot.temple.name}
            </p>
            <h2 id="booking-heading" className="text-3xl">
              {b.slot.darshanType.name}
            </h2>
            <p className="text-lg">{bookingWhen(t, locale, b)}</p>
          </div>
          <dl className="grid gap-x-6 gap-y-3 border-t border-dashed border-border p-6 sm:grid-cols-[auto_1fr]">
            <dt className="font-medium text-text-muted">{t("bookings.temple")}</dt>
            <dd>
              <Link
                href={lp(`/temples/${b.slot.temple.slug}`)}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {b.slot.temple.name}
              </Link>
            </dd>
            {b.amountPaise > 0 && (
              <>
                <dt className="font-medium text-text-muted">{t("bookings.amount")}</dt>
                <dd data-testid="payment-status">
                  {payment?.status === "REFUNDED"
                    ? t("bookings.refunded", { amount: formatRupees(b.amountPaise, locale) })
                    : payment?.status === "REFUND_PENDING"
                      ? t("bookings.refundPending", { amount: formatRupees(b.amountPaise, locale) })
                      : `${t("bookings.paid")}: ${t("bookings.paidTest", { amount: formatRupees(b.amountPaise, locale) })}`}
                </dd>
              </>
            )}
            <dt className="font-medium text-text-muted">{t("bookings.ref")}</dt>
            <dd className="font-mono text-xl font-semibold tracking-wider">{b.ref}</dd>
            <dt className="font-medium text-text-muted">{t("bookings.attendees")}</dt>
            <dd>
              {peopleLabel(t, b.pax)}
              <ul className="mt-1 list-disc pl-5">
                {b.attendees.map((a, i) => (
                  <li key={i}>
                    {a.displayName}{" "}
                    <span className="text-text-muted">({t(`book.age.${a.ageBand}` as MessageKey)})</span>
                  </li>
                ))}
              </ul>
            </dd>
          </dl>
          {b.status === "CONFIRMED" && (
            <div className="px-6 pb-6">
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.slot.temple.name)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border px-5 font-semibold hover:border-primary/60"
              >
                {t("bookings.directions")} <span aria-hidden="true">↗</span>
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          )}
        </section>

        {b.status === "CONFIRMED" && new Date(b.slot.endsAt).getTime() + 60 * 60_000 > Date.now() && (
          <EntryPass bookingRef={b.ref} pax={b.pax} admitted={b.admitted} />
        )}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <section className="flex flex-col gap-3">
        {b.status !== "CONFIRMED" ? (
          b.cancelledAt && (
            <p className="text-text-muted">
              {t("bookings.cancelledOn", { time: timeFmt.format(new Date(b.cancelledAt)) })}
            </p>
          )
        ) : b.cancellable ? (
          !asking ? (
            <>
              <p className="text-sm text-text-muted">
                {t("bookings.cancelBefore", { time: timeFmt.format(new Date(b.cancelBefore)) })}
              </p>
              <button
                type="button"
                onClick={() => setAsking(true)}
                className="min-h-12 self-start rounded-md border border-danger/50 px-5 font-medium text-danger hover:bg-danger/5"
              >
                {t("bookings.cancel")}
              </button>
            </>
          ) : (
            <div
              role="group"
              aria-label={t("bookings.cancel")}
              className="flex flex-col gap-3 rounded-md border border-danger/40 bg-danger/5 p-4"
            >
              <p>{t("bookings.cancelConfirm")}</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={busy} onClick={() => void cancel()} className={ui.btnDanger}>
                  {t("bookings.cancelYes")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAsking(false)}
                  className="min-h-12 rounded-md border border-border bg-surface px-5 font-medium hover:bg-surface-muted"
                >
                  {t("bookings.cancelNo")}
                </button>
              </div>
            </div>
          )
        ) : (
          <p className="text-text-muted">{t("bookings.cannotCancel")}</p>
        )}
      </section>

      <Link
        href={lp("/bookings")}
        className="self-start font-medium text-primary underline-offset-4 hover:underline"
      >
        ← {t("bookings.title")}
      </Link>
    </>
  );
}

export default function BookingPage() {
  return (
    <div className="container-page flex max-w-7xl flex-col gap-8 py-10 sm:py-14">
      <Suspense>
        <BookingDetail />
      </Suspense>
    </div>
  );
}
