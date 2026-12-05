import Link from "next/link";
import type { Festival } from "@mds/contracts";
import { cx } from "@mds/ui-web";
import { INTL_LOCALE, type Locale, type MessageKey, type Translator } from "@mds/i18n";
import { formatDate } from "@/lib/format";
import { daysUntil } from "@/lib/festivals";
import { localePath, stateName } from "@/lib/locale";

function part(iso: string, locale: Locale, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { ...opts, timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

/** "Today", "In 12 days", "Happening now" or "Already passed", relative to India's date. */
export function whenLabel(f: Festival, today: string, t: Translator): { text: string; past: boolean } {
  const start = daysUntil(today, f.startsOn);
  const end = daysUntil(today, f.endsOn);
  if (end < 0) return { text: t("festivals.past"), past: true };
  if (start <= 0 && f.startsOn !== f.endsOn) return { text: t("festivals.ongoing"), past: false };
  if (start === 0) return { text: t("festivals.today"), past: false };
  if (start === 1) return { text: t("festivals.tomorrow"), past: false };
  return { text: t("festivals.inDays", { days: start }), past: false };
}

/** A festival with its date, how the date was obtained, crowd warning, temples and source. */
export function FestivalCard({
  f,
  today,
  t,
  locale,
  compact = false,
  headingLevel = 3,
}: {
  f: Festival;
  today: string;
  t: Translator;
  locale: Locale;
  compact?: boolean;
  headingLevel?: 2 | 3;
}) {
  const when = whenLabel(f, today, t);
  const H = headingLevel === 2 ? "h2" : "h3";
  const multiDay = f.startsOn !== f.endsOn;
  return (
    <article
      className={cx(
        "flex h-full gap-4 rounded-xl border bg-surface p-4 sm:p-5",
        when.past ? "border-border opacity-75" : "border-border hover:border-primary/50",
      )}
    >
      <div
        className={cx(
          "flex w-16 shrink-0 flex-col items-center justify-start rounded-lg py-2 text-center sm:w-20",
          when.past ? "bg-surface-muted text-text-muted" : "bg-primary/10 text-primary",
        )}
        aria-hidden="true"
      >
        <span className="text-xs font-semibold uppercase tracking-wide">
          {part(f.startsOn, locale, { month: "short" })}
        </span>
        <span className="font-serif text-3xl font-semibold leading-none sm:text-4xl">
          {part(f.startsOn, locale, { day: "numeric" })}
        </span>
        <span className="mt-1 text-xs">{part(f.startsOn, locale, { weekday: "short" })}</span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <H className="text-lg font-semibold leading-snug">{f.name}</H>
          {f.altName && <span className="text-sm text-text-muted">{f.altName}</span>}
        </div>
        <p className="text-sm font-medium">
          {multiDay
            ? t("festivals.range", { from: formatDate(f.startsOn, locale), to: formatDate(f.endsOn, locale) })
            : `${formatDate(f.startsOn, locale)} · ${part(f.startsOn, locale, { weekday: "long" })}`}
        </p>
        <ul className="flex flex-wrap gap-1.5 text-xs font-medium">
          <li
            className={cx(
              "rounded-full border px-2.5 py-1",
              when.past ? "border-border text-text-muted" : "border-primary/40 bg-primary/5 text-primary",
            )}
          >
            {when.text}
          </li>
          {f.busy && !when.past && (
            <li className="rounded-full border border-warning/50 bg-warning/5 px-2.5 py-1 text-warning">
              <span aria-hidden="true">● </span>
              {t("festivals.busy")}
            </li>
          )}
          <li
            className={cx(
              "rounded-full border px-2.5 py-1",
              f.dateBasis === "EXPECTED" ? "border-warning/50 text-warning" : "border-border text-text-muted",
            )}
          >
            {t(`festivals.basis.${f.dateBasis}` as MessageKey)}
          </li>
          <li className="rounded-full border border-border px-2.5 py-1 text-text-muted">
            {f.regions.length
              ? t("festivals.regions", { regions: f.regions.map((r) => stateName(r, locale)).join(", ") })
              : t(`festivals.kind.${f.kind}` as MessageKey)}
          </li>
        </ul>
        {!compact && <p className="text-sm leading-relaxed text-text-muted">{f.description}</p>}
        {f.temples.length > 0 && (
          <div className="flex flex-col gap-1">
            {!compact && <p className="text-sm font-semibold">{t("festivals.atTemples")}</p>}
            <ul className="flex flex-col gap-1 text-sm">
              {f.temples.map((tl) => (
                <li key={tl.slug}>
                  <Link
                    href={localePath(locale, `/temples/${tl.slug}`)}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {tl.name}
                  </Link>
                  {!compact && <span className="text-text-muted"> — {tl.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!compact && (
          <p className="text-xs text-text-muted">
            {f.dateNote && <span className="block">{f.dateNote}</span>}
            <a
              href={f.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-text"
            >
              {t("festivals.source", { title: f.source.title })}
            </a>
            {" · "}
            {t("festivals.checked", { date: formatDate(f.verifiedAt, locale) })}
          </p>
        )}
      </div>
    </article>
  );
}
