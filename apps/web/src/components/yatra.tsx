"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  passportKey,
  assistanceOptions,
  toggleAssistance,
  comfortPlan,
  saveYatra,
  preparation,
  toggleTask,
  itineraryFocus,
  stopNotes,
  nextVisit,
  validRoute,
  yatraDay,
  type Booking,
  type YatraRoute,
} from "@mds/contracts";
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
export function useRoute() {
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
      if (read() !== raw) {
        window.dispatchEvent(new Event("storage"));
        setFailed(true);
        return false;
      }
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
export function SaveYatra({ days, party }: { party: number; days: YatraRoute["days"] }) {
  const { route, update, error, loading } = useRoute(),
    t = useT(),
    lp = useLocalePath();
  const saved = route && route.party === party && JSON.stringify(days) === JSON.stringify(route.days);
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
            onClick={() => update(saveYatra(route, { days, party, at: Date.now() }))}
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
function AssistancePanel({ route, update }: { route: YatraRoute; update: (r: YatraRoute) => void }) {
  const t = useT(),
    lp = useLocalePath(),
    params = comfortPlan(route);
  return (
    <section className="rounded-xl border border-border bg-surface p-6 shadow-sm">
      <h2 className="font-serif text-3xl">{t("yatra.assist")}</h2>
      {route.party && (
        <p className="mt-2 font-semibold text-primary">
          {t("trip.smart.party")} · {route.party}
        </p>
      )}
      <p className="mt-2 text-text-muted">{t("yatra.assistHint")}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {assistanceOptions.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={!!route[option]}
            className="min-h-12 rounded-md border border-border px-4 py-2 font-semibold aria-pressed:bg-primary aria-pressed:text-on-primary"
            onClick={() => update(toggleAssistance(route, option))}
          >
            {route[option] && <span aria-hidden="true">✓ </span>}
            {t(`yatra.${option}`)}
          </button>
        ))}
      </div>
      {route.comfort && params && (
        <>
          <p className="mt-4 text-text-muted">{t("yatra.assistRest")}</p>
          <Link className={link} href={lp("/trip-planner?" + new URLSearchParams(params).toString())}>
            {t("yatra.assistPlan")} →
          </Link>
        </>
      )}
    </section>
  );
}
function Preparation({ route, update }: { route: YatraRoute; update: (route: YatraRoute) => void }) {
  const t = useT();
  const { list, selected } = preparation(route);
  return (
    <section className="rounded-xl border border-border bg-surface p-6 shadow-sm">
      <h2 className="font-serif text-3xl">{t("yatra.prepare")}</h2>
      <p role="status" className="mt-2 text-sm font-semibold text-primary">
        {t("yatra.progress", { done: selected.length, total: list.length })}
      </p>
      <div aria-hidden="true" className="my-4 flex gap-1">
        {list.map((task, i) => (
          <span
            key={task}
            className={"h-1.5 flex-1 rounded-full " + (i < selected.length ? "bg-primary" : "bg-border")}
          />
        ))}
      </div>
      <ul className="divide-y divide-border">
        {list.map((task) => (
          <li key={task}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 py-3">
              <input
                className="size-5 shrink-0 accent-primary"
                type="checkbox"
                checked={selected.includes(task)}
                onChange={() => update(toggleTask(route, task))}
              />
              <span className={selected.includes(task) ? "text-text-muted line-through" : ""}>
                {t(`yatra.task.${task}`)}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
export function Yatra() {
  const [privacy, setPrivacy] = useState<"idle" | "confirm" | "cleared" | "failedClear">("idle");
  function clearLocal() {
    try {
      localStorage.removeItem(key);
      localStorage.removeItem(passportKey);
      setPrivacy("cleared");
    } catch {
      setPrivacy("failedClear");
    } finally {
      window.dispatchEvent(new Event("storage"));
    }
  }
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
  const focus = route ? itineraryFocus(route, now) : null;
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
        <div className="flex min-w-0 flex-col gap-5">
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
              <Link className={link} href={lp("/passport")}>
                {t("passport.title")} →
              </Link>
              <Link className={link} href={lp("/bookings")}>
                {t("account.myBookings")}
              </Link>
              <Link className={link} href={lp("/narad")}>
                {t(route ? "yatra.askNarad" : "narad.title")} →
              </Link>
            </nav>
          </section>
          {route && <AssistancePanel route={route} update={update} />}
          {route && <Preparation route={route} update={update} />}
        </div>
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
              {!focus && <p className="my-4 text-text-muted">{t("yatra.ended")}</p>}
              {route.days.map((day) => (
                <div key={day.date} className="border-t border-border py-5">
                  <p className="eyebrow">{t(yatraDay(day.date, now))}</p>
                  <h3 className="my-2 font-serif text-2xl">{formatDate(day.date, locale)}</h3>
                  {day.extra && <p className="font-semibold text-primary">{t("yatra.extra")}</p>}
                  {focus?.day === day && !focus.place && (
                    <p className="font-semibold text-primary">{t("yatra.focus")}</p>
                  )}
                  {!day.places.length && <p>{t("journey.travel")}</p>}
                  <ol
                    className={
                      "ml-1 border-l border-border pl-5 " +
                      (route.comfort ? "text-xl leading-relaxed [&_p]:text-lg [&_span]:text-lg" : "")
                    }
                  >
                    {day.places.map((p, i) => (
                      <li
                        key={i}
                        className="relative flex flex-wrap items-baseline gap-x-4 py-2 before:absolute before:top-4 before:-left-[25px] before:size-2 before:rounded-full before:bg-primary"
                      >
                        {p === focus?.place && (
                          <p className="w-full text-sm font-semibold text-primary">{t("yatra.focus")}</p>
                        )}
                        {p.depart && (
                          <p className="w-full text-sm">
                            {t("trip.smart.depart", { time: formatTime(p.depart) + " IST" })}
                          </p>
                        )}
                        {p.arrival && (
                          <span className="text-sm tabular-nums">
                            {t("trip.smart.arrival")} · {formatTime(p.arrival)} IST
                          </span>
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
                        {p.until && (
                          <p className="w-full text-sm text-text-muted">
                            {t("trip.smart.until", { time: formatTime(p.until) + " IST" })}
                          </p>
                        )}
                        {route.comfort && (
                          <div className="my-3 w-full rounded-lg border border-border bg-surface-muted p-4">
                            <p className="font-semibold">{t("trip.smart.access")}</p>
                            <p className="mt-1 break-words">{p.access || t("yatra.assistUnknown")}</p>
                          </div>
                        )}
                        {stopNotes(p).map((k) => (
                          <p key={k} className="w-full text-sm font-medium text-primary">
                            {t(k)}
                          </p>
                        ))}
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
      <section className="mt-8 flex flex-col gap-2 rounded-xl border border-border bg-surface p-5">
        <h2 className="font-serif text-2xl">{t("yatra.shared")}</h2>
        <p className="text-sm text-text-muted" aria-live="polite">
          {privacy === "confirm"
            ? t("yatra.confirmClear")
            : privacy === "idle"
              ? t("yatra.retained")
              : t(privacy === "cleared" ? "yatra.cleared" : "yatra.failedClear")}
        </p>
        <div className="flex flex-wrap gap-x-6">
          {privacy === "confirm" ? (
            <>
              <button className={link} onClick={() => setPrivacy("idle")}>
                {t("common.cancel")}
              </button>
              <button className="min-h-12 font-semibold text-danger" onClick={clearLocal}>
                {t("yatra.clearBoth")}
              </button>
            </>
          ) : (
            <button className={link} onClick={() => setPrivacy("confirm")}>
              {t("yatra.clear")}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
