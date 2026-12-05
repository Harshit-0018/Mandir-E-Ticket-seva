import type { Metadata } from "next";
import Link from "next/link";
import type { Festival } from "@mds/contracts";
import { INTL_LOCALE } from "@mds/i18n";
import { Alert, EmptyState, cx } from "@mds/ui-web";
import { FestivalCard, whenLabel } from "@/components/festival-card";
import { NaradFab } from "@/components/narad-fab";
import { CatalogUnavailableError } from "@/lib/catalog";
import { FESTIVAL_YEARS, getFestivals, istToday } from "@/lib/festivals";
import { getI18n } from "@/lib/i18n";
import { localePath } from "@/lib/locale";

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
      languages: { en: localePath("en", "/festivals"), hi: localePath("hi", "/festivals") },
    },
    robots: sp.year ? { index: false, follow: true } : undefined,
  };
}

export default async function FestivalsPage({ searchParams }: { searchParams: SP }) {
  const { t, lp, locale } = await getI18n();
  const today = istToday();
  const year = pickYear((await searchParams).year, today);

  let items: Festival[] = [];
  let unavailable = false;
  try {
    items = (await getFestivals({ from: `${year}-01-01`, to: `${year}-12-31`, locale })).items;
  } catch (e) {
    if (!(e instanceof CatalogUnavailableError)) throw e;
    unavailable = true;
  }

  const next = items.find((f) => !whenLabel(f, today, t).past);
  const months = new Map<string, Festival[]>();
  for (const f of items) {
    const key = f.startsOn.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), f]);
  }
  const monthName = (key: string) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${key}-01T00:00:00Z`),
    );

  return (
    <>
      <section className="border-b border-border bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-12 sm:px-6 sm:py-16">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">
            {FESTIVAL_YEARS[0]}–{FESTIVAL_YEARS.at(-1)}
          </p>
          <h1 className="font-serif text-3xl leading-tight sm:text-5xl">{t("festivals.title")}</h1>
          <p className="max-w-3xl text-lg text-text-muted">{t("festivals.subtitle")}</p>
          <nav aria-label={t("festivals.yearTabs")}>
            <ul className="flex flex-wrap gap-2">
              {FESTIVAL_YEARS.map((y) => (
                <li key={y}>
                  <Link
                    href={lp(`/festivals?year=${y}`)}
                    aria-current={y === year ? "page" : undefined}
                    className={cx(
                      "inline-flex min-h-12 min-w-24 items-center justify-center rounded-full border px-6 text-lg font-semibold",
                      y === year
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface hover:border-primary",
                    )}
                  >
                    {y}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>

      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-10 sm:px-6">
        {unavailable && <Alert tone="error">{t("festivals.unavailable")}</Alert>}

        {next && (
          <section aria-labelledby="next-heading" className="flex flex-col gap-3">
            <h2 id="next-heading" className="text-sm font-semibold uppercase tracking-widest text-primary">
              {t("festivals.next")}
            </h2>
            <div className="rounded-2xl border-2 border-primary/30 shadow-sm">
              <FestivalCard f={next} today={today} t={t} locale={locale} />
            </div>
          </section>
        )}

        <p className="rounded-lg border border-border bg-surface-muted p-4 text-sm leading-relaxed">
          {t("festivals.calcNote")}
        </p>

        {!unavailable && items.length === 0 && <EmptyState>{t("festivals.empty")}</EmptyState>}

        {[...months].map(([key, list]) => (
          <section key={key} aria-labelledby={`m-${key}`} className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
              <h2 id={`m-${key}`} className="font-serif text-2xl font-semibold">
                {monthName(key)}
              </h2>
              <span className="text-sm text-text-muted">
                {t("festivals.monthCount", { count: list.length })}
              </span>
            </div>
            <ul className="grid gap-4 lg:grid-cols-2">
              {list.map((f) => (
                <li key={f.id}>
                  <FestivalCard f={f} today={today} t={t} locale={locale} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <NaradFab label={t("festivals.askNarad")} href={lp("/narad")} />
    </>
  );
}
