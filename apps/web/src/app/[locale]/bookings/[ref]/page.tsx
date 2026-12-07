"use client";

import type { Booking } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert } from "@mds/ui-web";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { bookingWhen, BookingStatusBadge, peopleLabel } from "@/components/booking-card";
import { EntryPass } from "@/components/entry-pass";
import { api, problemText, useAccount } from "@/lib/client";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";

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
      <h1 className="font-serif text-3xl font-bold sm:text-4xl">
        {t("bookings.detailTitle", { ref: b.ref })}
      </h1>
      {isNew && b.status === "CONFIRMED" && !notice && (
        <Alert tone="success">{t("bookings.confirmedNotice")}</Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}
      {b.slot.temple.bookingMode === "DEMO" && <Alert tone="info">{t("book.demoNotice")}</Alert>}

      {b.status === "CONFIRMED" && new Date(b.slot.endsAt).getTime() + 60 * 60_000 > Date.now() && (
        <EntryPass bookingRef={b.ref} pax={b.pax} admitted={b.admitted} />
      )}

      <section
        aria-labelledby="booking-heading"
        className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-surface shadow-card p-5 sm:p-6"
      >
        <BookingStatusBadge status={b.status} />
        <h2 id="booking-heading" className="text-xl font-semibold">
          {b.slot.darshanType.name}
        </h2>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
          <dt className="font-medium">{t("bookings.temple")}</dt>
          <dd>
            <Link
              href={lp(`/temples/${b.slot.temple.slug}`)}
              className="text-primary underline-offset-4 hover:underline"
            >
              {b.slot.temple.name}
            </Link>
          </dd>
          <dt className="font-medium">{t("bookings.when")}</dt>
          <dd>{bookingWhen(t, locale, b)}</dd>
          <dt className="font-medium">{t("bookings.ref")}</dt>
          <dd className="font-mono text-lg tracking-wider">{b.ref}</dd>
          <dt className="font-medium">{t("bookings.attendees")}</dt>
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
      </section>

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
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void cancel()}
                  className="min-h-12 rounded-md bg-danger px-5 font-medium text-white hover:brightness-95 disabled:opacity-60"
                >
                  {t("bookings.cancelYes")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAsking(false)}
                  className="min-h-12 rounded-xl border-2 border-border bg-surface px-5 font-medium hover:bg-surface-muted"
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
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Suspense>
        <BookingDetail />
      </Suspense>
    </div>
  );
}
