"use client";

import type { Booking } from "@mds/contracts";
import { Alert, Badge } from "@mds/ui-web";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  bookingWhen,
  BookingStatusBadge,
  DateBlock,
  peopleLabel,
  untilText,
} from "@/components/booking-card";
import { EmptyPanel } from "@/components/empty-panel";
import { WaitlistSection } from "@/components/waitlist-section";
import { api, useAccount } from "@/lib/client";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";

function MyBookings() {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const when = useSearchParams().get("when") === "past" ? "past" : "upcoming";
  const account = useAccount();
  const router = useRouter();
  const [items, setItems] = useState<Booking[] | null>(null);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (account.status === "signed-out")
      router.replace(lp(`/sign-in?returnTo=${encodeURIComponent("/bookings")}`));
    if (account.status !== "signed-in") return;
    setItems(null);
    api
      .GET("/v1/me/bookings", { params: { query: { when } } })
      .then(({ data }) => (data ? setItems(data.items) : setError(true)))
      .catch(() => setError(true));
  }, [account.status, when, router, lp]);

  const tab = (key: "upcoming" | "past") => (
    <Link
      href={lp(key === "past" ? "/bookings?when=past" : "/bookings")}
      aria-current={when === key ? "page" : undefined}
      className="inline-flex min-h-11 items-center rounded-xl px-5 font-semibold text-text-muted hover:bg-accent-soft hover:text-text aria-[current=page]:bg-primary aria-[current=page]:text-on-primary"
    >
      {t(`bookings.${key}`)}
    </Link>
  );

  return (
    <>
      <nav
        aria-label={t("bookings.title")}
        className="flex w-fit gap-1 rounded-2xl border border-border bg-surface p-1.5 shadow-card"
      >
        {tab("upcoming")}
        {tab("past")}
      </nav>
      {when === "upcoming" && account.status === "signed-in" && <WaitlistSection />}
      {error && <Alert tone="error">{t("bookings.error")}</Alert>}
      {!items && !error && (
        <ul aria-busy="true" aria-label={t("bookings.loading")} className="flex flex-col gap-4">
          {[0, 1].map((i) => (
            <li
              key={i}
              className="flex h-32 animate-pulse gap-4 rounded-3xl bg-surface p-4 shadow-card motion-reduce:animate-none"
            >
              <span className="w-20 rounded-2xl bg-surface-muted" />
              <span className="flex flex-1 flex-col gap-3 py-2">
                <span className="h-4 w-1/4 rounded bg-surface-muted" />
                <span className="h-5 w-2/3 rounded bg-surface-muted" />
                <span className="h-4 w-1/2 rounded bg-surface-muted" />
              </span>
            </li>
          ))}
        </ul>
      )}
      {items && items.length === 0 && (
        <EmptyPanel
          text={t("bookings.empty")}
          action={{ href: lp("/temples"), label: t("bookings.findTemple") }}
        />
      )}
      {items && items.length > 0 && (
        <ul className="flex flex-col gap-3">
          {items.map((b) => (
            <li
              key={b.ref}
              className="group relative flex items-stretch gap-4 rounded-3xl border border-border/70 bg-surface p-3 shadow-card transition-shadow focus-within:shadow-lift hover:shadow-lift sm:gap-5 sm:p-4"
            >
              <DateBlock localDate={b.slot.localDate} locale={locale} />
              <div className="flex min-w-0 flex-1 flex-col gap-1 border-l-2 border-dashed border-border pl-4 sm:pl-5">
                <div className="flex flex-wrap items-center gap-2">
                  <BookingStatusBadge status={b.status} />
                  {b.slot.temple.bookingMode === "DEMO" && (
                    <Badge tone="warning">{t("search.demoBadge")}</Badge>
                  )}
                  {when === "upcoming" && b.status === "CONFIRMED" && untilText(t, b.slot.startsAt, now) && (
                    <span className="text-sm font-semibold text-primary">
                      {t("bookings.startsIn", { time: untilText(t, b.slot.startsAt, now) ?? "" })}
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold">
                  <Link
                    href={lp(`/bookings/${b.ref}`)}
                    className="after:absolute after:inset-0 after:rounded-3xl focus:outline-none"
                  >
                    {b.slot.darshanType.name} · {b.slot.temple.name}
                  </Link>
                </h2>
                <p>{bookingWhen(t, locale, b)}</p>
                <p className="text-sm text-text-muted">
                  {peopleLabel(t, b.pax)} · {t("bookings.ref")}: <span className="font-mono">{b.ref}</span>
                </p>
              </div>
              <span
                aria-hidden="true"
                className="hidden items-center self-center rounded-xl bg-accent-soft px-4 py-2 font-semibold text-text group-hover:bg-accent group-hover:text-on-accent sm:flex"
              >
                {t("bookings.viewPass")} →
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function MyBookingsPage() {
  const t = useT();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="font-serif text-3xl font-bold sm:text-4xl">{t("bookings.title")}</h1>
      <Suspense>
        <MyBookings />
      </Suspense>
    </div>
  );
}
