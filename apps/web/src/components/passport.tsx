"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addStamp,
  passportDay,
  passportKey,
  passportSummary,
  readPassport,
  stampId,
  type PassportTemple,
  type Stamp,
} from "@mds/contracts";
import { useT, useLocale, useLocalePath } from "@/lib/i18n-client";
import { formatDate } from "@/lib/format";
import { Alert } from "@mds/ui-web";

function read() {
  const raw = localStorage.getItem(passportKey);
  return readPassport(raw === null ? null : JSON.parse(raw));
}
const button = "min-h-12 rounded-md bg-primary px-5 font-semibold text-on-primary disabled:opacity-60";
const link = "inline-flex min-h-12 items-center font-semibold text-primary hover:underline";
const field = "mt-2 min-h-12 w-full min-w-0 rounded-md border border-border bg-background px-3 font-normal";
function Seal({ n }: { n: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid size-20 shrink-0 rotate-[-7deg] place-content-center rounded-full border-2 border-primary text-primary outline outline-1 outline-offset-[-6px] outline-primary"
    >
      <svg
        className="mx-auto size-8"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      >
        <path d="M12 1v4m0-4 5 1-5 1M7 12l5-7 5 7M4 13h16M6 13v8m12-8v8M3 21h18M10 21v-4a2 2 0 0 1 4 0v4" />
      </svg>
      <span className="font-serif text-lg leading-none">· {String(n).padStart(2, "0")} ·</span>
    </div>
  );
}
export function Passport({ places, initial }: { places: PassportTemple[] | null; initial: string }) {
  const t = useT(),
    locale = useLocale(),
    lp = useLocalePath(),
    router = useRouter();
  const [items, setItems] = useState<Stamp[] | null>(null);
  const [slug, setSlug] = useState(initial),
    [date, setDate] = useState(""),
    [remove, setRemove] = useState("");
  const [error, setError] = useState<
    "passport.pick" | "passport.invalid" | "passport.duplicate" | "passport.failed" | null
  >(null);
  const [notice, setNotice] = useState<"passport.saved" | "passport.removed" | null>(null);
  useEffect(() => {
    const sync = () => {
      try {
        setItems(read());
        setError(null);
        setRemove("");
        setNotice(null);
      } catch {
        setError("passport.failed");
        setItems(null);
      }
    };
    sync();
    setDate(passportDay());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function save(id?: string) {
    setNotice(null);
    try {
      const latest = read();
      const next = id ? latest.filter((s) => stampId(s) !== id) : addStamp(latest, places ?? [], slug, date);
      if (typeof next === "string") {
        setError(next);
        return;
      }
      if (next.length) localStorage.setItem(passportKey, JSON.stringify(next));
      else localStorage.removeItem(passportKey);
      setItems(next);
      setRemove("");
      setError(null);
      setNotice(id ? "passport.removed" : "passport.saved");
    } catch {
      setError("passport.failed");
    }
  }
  const counts = passportSummary(items ?? []);
  return (
    <div className="container-page max-w-6xl pb-16 pt-5">
      <Link className={link} href={lp("/my-yatra")}>
        ← {t("yatra.title")}
      </Link>
      <header className="mb-8 mt-3 flex flex-wrap items-center justify-between gap-6 rounded-xl bg-primary p-6 text-on-primary sm:p-9">
        <div>
          <h1 className="display-title text-balance text-4xl sm:text-5xl">{t("passport.title")}</h1>
          <p className="mt-3">{t("passport.lead")}</p>
        </div>
        {items && (
          <dl className="flex flex-wrap gap-7">
            {(["temples", "visits"] as const).map((k) => (
              <div key={k} className="flex flex-col-reverse">
                <dt>{t(`passport.${k}`)}</dt>
                <dd className="font-serif text-4xl">{counts[k]}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>
      {error && <Alert tone="error">{t(error)}</Alert>}
      <p role="status" className="mb-3 font-semibold text-primary">
        {notice && t(notice)}
      </p>
      <div className="grid items-start gap-7 lg:grid-cols-[2fr_3fr]">
        <section className="min-w-0 rounded-xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="font-serif text-3xl">{t("passport.add")}</h2>
          <p className="my-4 text-sm leading-relaxed text-text-muted">{t("passport.privacy")}</p>
          {places?.length ? (
            <form
              autoComplete="off"
              className="grid gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
            >
              <label className="min-w-0 font-semibold">
                {t("app.temple")}
                <select value={slug} onChange={(e) => setSlug(e.target.value)} className={field}>
                  <option value="">{t("passport.pick")}</option>
                  {places.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name} · {p.city}
                    </option>
                  ))}
                </select>
              </label>
              <label className="min-w-0 font-semibold">
                {t("passport.date")}
                <input
                  className={field}
                  type="date"
                  value={date}
                  max={passportDay()}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <button disabled={!items} className={button}>
                {t("passport.save")}
              </button>
            </form>
          ) : (
            <>
              <p>{t("trip.unavailable")}</p>
              <button type="button" className={link} onClick={() => router.refresh()}>
                {t("common.retry")}
              </button>
            </>
          )}
        </section>
        <section className="min-w-0">
          <h2 className="mb-4 font-serif text-3xl">{t("passport.history")}</h2>
          {!items ? (
            !error && <div aria-busy="true" className="h-32 animate-pulse rounded-lg bg-surface-muted" />
          ) : !items.length ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center">
              <h3 className="font-serif text-2xl">{t("passport.empty")}</h3>
              <p className="mt-3 text-text-muted">{t("passport.hint")}</p>
            </div>
          ) : (
            <ol className="grid gap-4">
              {items.map((item, i) => {
                const id = stampId(item),
                  p = places?.find((x) => x.slug === item.slug);
                return (
                  <li key={id} className="rounded-xl border border-border bg-surface px-5 pt-6 shadow-sm">
                    <div className="flex items-center gap-5 pb-4">
                      <Seal n={items.length - i} />
                      <div className="min-w-0">
                        <time dateTime={item.date} className="text-sm font-semibold text-primary">
                          {formatDate(item.date, locale)}
                        </time>
                        <h3 className="mt-1 break-words font-serif text-2xl">
                          {p ? (
                            <Link
                              className="inline-flex min-h-12 items-center hover:underline"
                              href={lp("/temples/" + p.slug)}
                            >
                              {p.name}
                            </Link>
                          ) : (
                            t("passport.unlisted")
                          )}
                        </h3>
                        {p && <p className="text-text-muted">{p.city}</p>}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-x-5 border-t border-dashed border-border">
                      {remove === id && (
                        <>
                          <p className="w-full pt-3">{t("passport.confirm")}</p>
                          <button className={link} onClick={() => setRemove("")}>
                            {t("common.cancel")}
                          </button>
                        </>
                      )}
                      <button className={link} onClick={() => (remove === id ? save(id) : setRemove(id))}>
                        {t("passport.remove")}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
