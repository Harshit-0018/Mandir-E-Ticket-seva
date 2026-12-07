"use client";

import type { Booking } from "@mds/contracts";
import { Alert, Badge } from "@mds/ui-web";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { bookingWhen, BookingStatusBadge, peopleLabel } from "@/components/booking-card";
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
      className={`inline-flex min-h-11 items-center rounded-md px-4 font-medium ${when === key ? "bg-primary text-on-primary" : "border border-border hover:bg-surface-muted"}`}
    >
      {t(`bookings.${key}`)}
    </Link>
  );

  return (
    <>
      <nav aria-label={t("bookings.title")} className="flex gap-2">
        {tab("upcoming")}
        {tab("past")}
      </nav>
      {when === "upcoming" && account.status === "signed-in" && <WaitlistSection />}
      {error && <Alert tone="error">{t("bookings.error")}</Alert>}
      {!items && !error && <p className="text-text-muted">{t("bookings.loading")}</p>}
      {items && items.length === 0 && (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border p-6">
          <p>{t("bookings.empty")}</p>
          <Link href={lp("/temples")} className="font-medium text-primary underline-offset-4 hover:underline">
            {t("bookings.findTemple")}
          </Link>
        </div>
      )}
      {items && items.length > 0 && (
        <ul className="flex flex-col gap-3">
          {items.map((b) => (
            <li
              key={b.ref}
              className="relative flex flex-col gap-1 rounded-2xl border border-border/70 bg-surface shadow-card p-4 focus-within:shadow-md hover:shadow-md"
            >
              <div className="flex flex-wrap items-center gap-2">
                <BookingStatusBadge status={b.status} />
                {b.slot.temple.bookingMode === "DEMO" && (
                  <Badge tone="warning">{t("search.demoBadge")}</Badge>
                )}
              </div>
              <h2 className="text-lg font-semibold">
                <Link
                  href={lp(`/bookings/${b.ref}`)}
                  className="after:absolute after:inset-0 focus:outline-none"
                >
                  {b.slot.darshanType.name} · {b.slot.temple.name}
                </Link>
              </h2>
              <p>{bookingWhen(t, locale, b)}</p>
              <p className="text-sm text-text-muted">
                {peopleLabel(t, b.pax)} · {t("bookings.ref")}: <span className="font-mono">{b.ref}</span>
              </p>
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
