"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { nextVisit, validRoute, yatraDay, type Booking, type YatraRoute } from "@mds/contracts";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { api, useAccount } from "@/lib/client";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";
import { bookingWhen, peopleLabel, DateBlock } from "./booking-card";

const key = "mds.route.v1";
function read() {
  try {
    return localStorage.getItem(key);
  } catch {
    return false as const;
  }
}
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  return () => window.removeEventListener("storage", fn);
}
function useRoute() {
  const raw = useSyncExternalStore(subscribe, read, () => undefined);
  const [failed, setFailed] = useState(false);
  let route: YatraRoute | null = null;
  try {
    if (raw) route = validRoute(JSON.parse(raw));
  } catch {
    /* Handle malformed local data as unavailable. */
  }
  function update(value: YatraRoute | null) {
    try {
      if (value) localStorage.setItem(key, JSON.stringify(value));
      else localStorage.removeItem(key);
      setFailed(false);
      window.dispatchEvent(new Event("storage"));
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }
  return {
    route,
    update,
    loading: raw === undefined,
    error: failed || raw === false || (typeof raw === "string" && !route),
  };
}
const action =
  "inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-5 font-semibold text-on-primary hover:bg-primary-hover";
const link =
  "inline-flex min-h-12 items-center font-semibold text-primary underline-offset-4 hover:underline";
export function SaveYatra({ days }: { days: YatraRoute["days"] }) {
  const { route, update, error, loading } = useRoute(),
    t = useT(),
    lp = useLocalePath();
  const saved = route && JSON.stringify(days) === JSON.stringify(route.days);
  return (
    <div className="print:hidden">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {saved ? (
          <span role="status">{t("yatra.saved")}</span>
        ) : (
          <button
            type="button"
            disabled={loading}
            className={action}
            onClick={() => update({ days, at: Date.now() })}
          >
            {t(route ? "yatra.replace" : "journey.save")}
          </button>
        )}
        <Link className={link} href={lp("/my-yatra")}>
          {t("yatra.title")} →
        </Link>
      </div>
      <p className="mt-2 text-sm text-text-muted">{t("yatra.note")}</p>
      {error && <p role="alert">{t("journey.failed")}</p>}
    </div>
  );
}
function Visit({ now }: { now: number }) {
  const t = useT(),
    lp = useLocalePath(),
    locale = useLocale();
  const [items, setItems] = useState<Booking[] | null>(null),
    [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .GET("/v1/me/bookings", { params: { query: { when: "upcoming" } } })
      .then(({ data }) => {
        if (active) {
          if (data) setItems(data.items);
          else setError(true);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  if (error) return <p role="alert">{t("bookings.error")}</p>;
  if (!items) return <Skeleton />;
  const b = nextVisit(items, now);
  return b ? (
    <div className="flex flex-wrap items-start gap-4">
      <DateBlock localDate={b.slot.localDate} locale={locale} />
      <div className="min-w-0 flex-1">
        {b.slot.temple.bookingMode === "DEMO" && <p className="eyebrow">{t("search.demoBadge")}</p>}
        <h3 className="font-serif text-2xl">{b.slot.temple.name}</h3>
        <p>{bookingWhen(t, locale, b)}</p>
        <p>{peopleLabel(t, b.pax)}</p>
        <Link className={link} href={lp("/bookings/" + encodeURIComponent(b.ref))}>
          {t("journey.open")} →
        </Link>
      </div>
    </div>
  ) : (
    <p>{t("yatra.none")}</p>
  );
}
function Skeleton() {
  return (
    <div
      aria-busy="true"
      className="h-20 animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none"
    />
  );
}
export function Yatra() {
  const t = useT(),
    lp = useLocalePath(),
    locale = useLocale(),
    account = useAccount();
  const { route, update, loading, error } = useRoute();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  return (
    <div className="container-page max-w-6xl py-10 sm:py-14">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-5">
        <div>
          <h1 className="display-title text-5xl">{t("yatra.title")}</h1>
          <p className="mt-2 text-lg text-text-muted">{t("yatra.lead")}</p>
        </div>
        <Link href={lp("/trip-planner")} className={action}>
          {t("trip.smart.name")} →
        </Link>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
        <section className="rounded-xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="eyebrow mb-5">{t("app.nextVisit")}</h2>
          {account.status === "loading" ? (
            <Skeleton />
          ) : account.status === "signed-in" ? (
            <Visit key={account.email} now={now} />
          ) : (
            <Link className={link} href={lp("/sign-in?returnTo=%2Fmy-yatra")}>
              {t("bookings.signInToSee")} →
            </Link>
          )}
          <nav className="mt-5 flex flex-wrap justify-between gap-x-4 border-t border-border pt-2">
            <Link className={link} href={lp("/bookings")}>
              {t("account.myBookings")}
            </Link>
            <Link className={link} href={lp("/narad")}>
              {t("narad.title")} →
            </Link>
          </nav>
        </section>
        <section className="rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          <h2 className="font-serif text-3xl">{t("journey.route")}</h2>
          {error && <p role="alert">{t("journey.failed")}</p>}
          {loading ? (
            <Skeleton />
          ) : route ? (
            <>
              <p className="my-3 text-sm text-text-muted">
                {t("journey.copy", { time: formatDateTime(new Date(route.at).toISOString(), locale) })}
              </p>
              {route.days.map((day) => (
                <div key={day.date} className="border-t border-border py-5">
                  <p className="eyebrow">{t(yatraDay(day.date, now))}</p>
                  <h3 className="my-2 font-serif text-2xl">{formatDate(day.date, locale)}</h3>
                  {!day.places.length && <p>{t("journey.travel")}</p>}
                  <ol className="ml-1 border-l border-border pl-5">
                    {day.places.map((p, i) => (
                      <li
                        key={i}
                        className="relative flex flex-wrap items-baseline gap-x-4 py-2 before:absolute before:top-4 before:-left-[25px] before:size-2 before:rounded-full before:bg-primary"
                      >
                        {p.arrival && (
                          <span className="text-sm tabular-nums">{formatTime(p.arrival)} IST</span>
                        )}
                        <div>
                          {p.slug ? (
                            <Link href={lp("/temples/" + p.slug)} className={link}>
                              {p.name} ↗
                            </Link>
                          ) : (
                            p.name
                          )}
                          <p className="text-sm text-text-muted">
                            {p.city}
                            {p.demo ? " · " + t("search.demoBadge") : ""}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
              <button type="button" className={link} onClick={() => update(null)}>
                {t("journey.remove")}
              </button>
            </>
          ) : (
            <p className="my-4">{t("yatra.empty")}</p>
          )}
          <p className="mt-3 border-t border-border pt-4 text-sm text-text-muted">{t("yatra.note")}</p>
        </section>
      </div>
    </div>
  );
}
