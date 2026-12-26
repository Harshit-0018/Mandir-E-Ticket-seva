"use client";
import { showDemoQueue } from "@mds/contracts";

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
import { PageIntro } from "@/components/page-intro";
import { EmptyPanel } from "@/components/empty-panel";
import { WaitlistSection } from "@/components/waitlist-section";
import { api, useAccount } from "@/lib/client";
import { ui } from "@/lib/ui";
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
      className={ui.tab}
    >
      {t(`bookings.${key}`)}
    </Link>
  );

  return (
    <>
      <nav aria-label={t("bookings.title")} className="flex gap-8 border-b border-border">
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
              className="flex h-32 animate-pulse gap-4 rounded-lg border border-border bg-surface p-4 motion-reduce:animate-none"
            >
              <span className="w-20 rounded-lg bg-surface-muted" />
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
        <ul className="grid gap-4 xl:grid-cols-2">
          {items.map((b) => (
            <li
              key={b.ref}
              className="group relative flex items-stretch gap-4 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-primary/50 sm:gap-5 sm:p-4"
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
                <h2 className="text-xl">
                  <Link
                    href={lp(`/bookings/${b.ref}`)}
                    className="after:absolute after:inset-0 after:rounded-lg focus:outline-none"
                  >
                    {b.slot.darshanType.name} · {b.slot.temple.name}
                  </Link>
                </h2>
                <p>{bookingWhen(t, locale, b)}</p>
                <p className="text-sm text-text-muted">
                  {peopleLabel(t, b.pax)} · {t("bookings.ref")}: <span className="font-mono">{b.ref}</span>
                </p>
              </div>
              {showDemoQueue(b, now) && (
                <Link
                  className="relative z-10 inline-flex min-h-12 items-center self-start rounded-lg bg-primary px-4 font-semibold text-on-primary sm:self-center"
                  href={lp(`/bookings/${b.ref}#demo-queue`)}
                >
                  {t("trip.queue.title")}
                </Link>
              )}
              <span
                aria-hidden="true"
                className="hidden items-center self-center rounded-md border border-border px-4 py-2 font-semibold text-primary transition-colors group-hover:border-primary sm:flex"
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
  const lp = useLocalePath();
  return (
    <div className="container-page flex max-w-7xl flex-col gap-8 py-10 sm:py-14">
      <PageIntro eyebrow={t("bookings.eyebrow")} title={t("bookings.title")} intro={t("bookings.intro")} />
      <Link className="inline-flex min-h-12 items-center font-semibold text-primary" href={lp("/my-yatra")}>
        {t("yatra.title")} →
      </Link>
      <Suspense>
        <MyBookings />
      </Suspense>
    </div>
  );
}
