import type { Metadata } from "next";
import Link from "next/link";
import type { Festival } from "@mds/contracts";
import { INTL_LOCALE } from "@mds/i18n";
import { Alert, EmptyState, cx } from "@mds/ui-web";
import { FestivalCard, whenLabel } from "@/components/festival-card";
import { CatalogUnavailableError } from "@/lib/catalog";
import { FESTIVAL_YEARS, getFestivals, istToday } from "@/lib/festivals";
import { getI18n } from "@/lib/i18n";
import { languageAlternates } from "@/lib/locale";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

function pickYear(raw: string | string[] | undefined, today: string): number {
  const y = Number(Array.isArray(raw) ? raw[0] : raw);
  if ((FESTIVAL_YEARS as readonly number[]).includes(y)) return y;
  const current = Number(today.slice(0, 4));
  return (FESTIVAL_YEARS as readonly number[]).includes(current) ? current : FESTIVAL_YEARS[0];
}

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const { t, lp } = await getI18n();
  const sp = await searchParams;
  return {
    title: t("festivals.metaTitle"),
    description: t("festivals.metaDescription"),
    alternates: {
      canonical: lp("/festivals"),
      languages: languageAlternates("/festivals"),
    },
    robots: sp.year ? { index: false, follow: true } : undefined,
  };
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function FestivalsPage({ searchParams }: { searchParams: SP }) {
  const { t, lp, locale } = await getI18n();
  const today = istToday();
  const sp = await searchParams;
  const year = pickYear(sp.year, today);

  let items: Festival[] = [];
  let unavailable = false;
  try {
    items = (await getFestivals({ from: `${year}-01-01`, to: `${year}-12-31`, locale })).items;
  } catch (e) {
    if (!(e instanceof CatalogUnavailableError)) throw e;
    unavailable = true;
  }

  const counts = Array.from(
    { length: 12 },
    (_, m) => items.filter((f) => Number(f.startsOn.slice(5, 7)) === m + 1).length,
  );
  const askedMonth = Number(one(sp.month));
  const month =
    askedMonth >= 1 && askedMonth <= 12
      ? askedMonth
      : Number(today.slice(0, 4)) === year
        ? Number(today.slice(5, 7))
        : Math.max(1, counts.findIndex((c) => c > 0) + 1);
  const mm = String(month).padStart(2, "0");
  const monthStart = `${year}-${mm}-01`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthEnd = `${year}-${mm}-${String(daysInMonth).padStart(2, "0")}`;
  const inMonth = items.filter((f) => f.startsOn <= monthEnd && f.endsOn >= monthStart);
  const selected = inMonth.find((f) => f.id === one(sp.f)) ?? null;
  const next = items.find((f) => !whenLabel(f, today, t).past);

  const fmt = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], { ...o, timeZone: "UTC" });
  const monthTitle = fmt({ month: "long", year: "numeric" }).format(new Date(`${monthStart}T00:00:00Z`));
  const shortMonth = fmt({ month: "short" });
  const weekday = fmt({ weekday: "short" });
  const weekdayLong = fmt({ weekday: "long", day: "numeric", month: "long" });
  // 2026-01-04 was a Sunday: the week starts on Sunday, as on Indian calendars.
  const weekdays = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(Date.UTC(2026, 0, 4 + i))));
  const lead = new Date(`${monthStart}T00:00:00Z`).getUTCDay();
  const cells: (number | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const href = (m: number, f?: string) => lp(`/festivals?year=${year}&month=${m}${f ? `&f=${f}` : ""}`);

  return (
    <>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-5 px-4 py-10 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h1 className="font-serif text-3xl font-bold leading-tight sm:text-5xl">
                {t("festivals.title")}
              </h1>
              <p className="max-w-3xl text-lg text-text-muted">{t("festivals.subtitle")}</p>
            </div>
            <nav aria-label={t("festivals.yearTabs")}>
              <ul className="flex gap-1 rounded-2xl border border-border bg-background p-1.5">
                {FESTIVAL_YEARS.map((y) => (
                  <li key={y}>
                    <Link
                      href={lp(`/festivals?year=${y}`)}
                      aria-current={y === year ? "page" : undefined}
                      className="inline-flex min-h-11 min-w-20 items-center justify-center rounded-xl px-4 text-lg font-semibold text-text-muted hover:bg-accent-soft aria-[current=page]:bg-brand aria-[current=page]:text-on-brand"
                    >
                      {y}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          <nav aria-label={t("festivals.monthTabs")} className="-mx-1 overflow-x-auto px-1 pb-1">
            <ul className="grid w-max grid-cols-12 gap-2">
              {counts.map((c, i) => (
                <li key={i}>
                  <Link
                    href={href(i + 1)}
                    aria-current={i + 1 === month ? "page" : undefined}
                    className="flex min-h-14 w-20 flex-col items-center justify-center rounded-xl border-2 border-border bg-background font-semibold hover:border-accent aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-on-primary"
                  >
                    {shortMonth.format(new Date(Date.UTC(year, i, 1)))}
                    <span className="text-xs font-medium">
                      {c === 1
                        ? t("festivals.monthCountOne")
                        : c > 0
                          ? t("festivals.monthCount", { count: c })
                          : "–"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-10">
        {unavailable && <Alert tone="error">{t("festivals.unavailable")}</Alert>}
        {!unavailable && items.length === 0 && <EmptyState>{t("festivals.empty")}</EmptyState>}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section
            aria-labelledby="month-heading"
            className="flex flex-col gap-4 rounded-3xl bg-surface p-4 shadow-card sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <Link
                href={href(month === 1 ? 12 : month - 1)}
                aria-label={shortMonth.format(new Date(Date.UTC(year, month - 2, 1)))}
                className={cx(
                  "inline-flex size-11 items-center justify-center rounded-xl border-2 border-border text-xl hover:border-accent",
                  month === 1 && "invisible",
                )}
              >
                ‹
              </Link>
              <h2 id="month-heading" className="font-serif text-2xl font-bold sm:text-3xl">
                {monthTitle}
              </h2>
              <Link
                href={href(month === 12 ? 1 : month + 1)}
                aria-label={shortMonth.format(new Date(Date.UTC(year, month, 1)))}
                className={cx(
                  "inline-flex size-11 items-center justify-center rounded-xl border-2 border-border text-xl hover:border-accent",
                  month === 12 && "invisible",
                )}
              >
                ›
              </Link>
            </div>
            <table className="w-full table-fixed border-separate border-spacing-1">
              <caption className="sr-only">{monthTitle}</caption>
              <thead>
                <tr>
                  {weekdays.map((d) => (
                    <th key={d} scope="col" className="pb-1 text-xs font-semibold uppercase text-text-muted">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((week, w) => (
                  <tr key={w}>
                    {week.map((day, i) => {
                      if (!day) return <td key={i} />;
                      const iso = `${year}-${mm}-${String(day).padStart(2, "0")}`;
                      const fests = inMonth.filter((f) => f.startsOn <= iso && f.endsOn >= iso);
                      const isToday = iso === today;
                      return (
                        <td
                          key={i}
                          className={cx(
                            "h-16 rounded-xl p-1 align-top sm:h-24 sm:p-1.5",
                            fests.length ? "bg-accent-soft" : "bg-background",
                            isToday && "ring-2 ring-primary",
                          )}
                        >
                          <span className="flex items-center justify-between text-sm font-semibold">
                            <span>
                              <span className="sr-only">
                                {weekdayLong.format(new Date(`${iso}T00:00:00Z`))}
                              </span>
                              <span aria-hidden="true">{day}</span>
                            </span>
                            {isToday && (
                              <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-on-primary">
                                {t("festivals.today")}
                              </span>
                            )}
                          </span>
                          <ul className="mt-1 flex flex-col gap-0.5">
                            {fests.map((f) => (
                              <li key={f.id}>
                                <Link
                                  href={`${href(month, f.id)}#festival-detail`}
                                  aria-current={selected?.id === f.id ? "true" : undefined}
                                  className="block min-h-6 truncate rounded-md bg-surface px-1 text-[11px] font-semibold leading-6 text-primary hover:bg-primary hover:text-on-primary aria-[current=true]:bg-primary aria-[current=true]:text-on-primary sm:text-xs"
                                >
                                  {f.name}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-sm text-text-muted">{t("festivals.calcNote")}</p>
          </section>

          <div id="festival-detail" className="flex flex-col gap-4">
            {selected ? (
              <>
                <FestivalCard f={selected} today={today} t={t} locale={locale} />
                <Link
                  href={href(month)}
                  className="self-start font-semibold text-primary underline-offset-4 hover:underline"
                >
                  ← {t("festivals.backToMonth")}
                </Link>
              </>
            ) : (
              <section aria-labelledby="list-heading" className="flex flex-col gap-3">
                <h2 id="list-heading" className="text-2xl font-bold">
                  {t("festivals.monthList")}
                </h2>
                {inMonth.length === 0 ? (
                  <EmptyState>{t("festivals.empty")}</EmptyState>
                ) : (
                  <>
                    <p className="text-sm text-text-muted">{t("festivals.selectHint")}</p>
                    <ul className="flex flex-col gap-2">
                      {inMonth.map((f) => (
                        <li key={f.id}>
                          <Link
                            href={`${href(month, f.id)}#festival-detail`}
                            className="flex min-h-14 items-center gap-4 rounded-2xl bg-surface p-3 shadow-card hover:shadow-lift"
                          >
                            <span className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-brand py-1.5 text-on-brand">
                              <span className="font-serif text-2xl font-bold leading-none">
                                {Number(f.startsOn.slice(8))}
                              </span>
                              <span className="text-[11px] text-on-brand-muted">
                                {weekday.format(new Date(`${f.startsOn}T00:00:00Z`))}
                              </span>
                            </span>
                            <span className="flex min-w-0 flex-col">
                              <span className="font-serif text-lg font-bold">{f.name}</span>
                              <span className="truncate text-sm text-text-muted">{f.altName}</span>
                            </span>
                            <span aria-hidden="true" className="ml-auto text-primary">
                              ›
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            )}
            {next && !selected && (
              <section aria-labelledby="next-heading" className="flex flex-col gap-2">
                <h2
                  id="next-heading"
                  className="text-sm font-semibold uppercase tracking-widest text-primary"
                >
                  {t("festivals.next")}
                </h2>
                <FestivalCard f={next} today={today} t={t} locale={locale} compact />
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
