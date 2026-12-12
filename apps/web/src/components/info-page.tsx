import type { MessageKey } from "@mds/i18n";
import { getI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

/** Date these pages last changed in substance. */
export const INFO_PAGES_UPDATED = "2026-12-03";

/**
 * About / Privacy / Terms. Text lives in the i18n catalogue (`<page>.intro`, `<page>.sN.title`,
 * `<page>.sN.body` with one paragraph per line) so both languages stay in step.
 */
export async function InfoPage({
  page,
  sections,
  legal,
}: {
  page: "about" | "privacy" | "terms";
  sections: number;
  legal?: boolean;
}) {
  const { t, locale } = await getI18n();
  const k = (s: string) => `${page}.${s}` as MessageKey;
  return (
    <article className="container-page flex max-w-3xl flex-col gap-8 py-10 sm:py-14">
      <header className="flex flex-col gap-3 border-b border-border pb-8">
        <p className="eyebrow">{t(legal ? "web.infoEyebrowLegal" : "web.infoEyebrow")}</p>
        <h1 className="display-title text-4xl leading-tight sm:text-5xl">{t(k("title"))}</h1>
        <p className="text-lg leading-relaxed text-text-muted">{t(k("intro"))}</p>
        {legal && (
          <p className="text-sm text-text-muted">
            {t("legal.updated", { date: formatDate(INFO_PAGES_UPDATED, locale) })} · {t("legal.reviewNote")}
          </p>
        )}
      </header>
      {Array.from({ length: sections }, (_, i) => i + 1).map((n) => (
        <section
          key={n}
          aria-labelledby={`${page}-s${n}`}
          className="grid gap-3 sm:grid-cols-[3rem_minmax(0,1fr)]"
        >
          <span aria-hidden="true" className="font-serif text-2xl leading-tight text-text-muted">
            {String(n).padStart(2, "0")}
          </span>
          <div className="flex flex-col gap-3">
            <h2 id={`${page}-s${n}`} className="text-2xl">
              {t(k(`s${n}.title`))}
            </h2>
            <ul className="flex list-disc flex-col gap-2 pl-5 leading-relaxed marker:text-primary">
              {t(k(`s${n}.body`))
                .split("\n")
                .map((line) => (
                  <li key={line}>{line}</li>
                ))}
            </ul>
          </div>
        </section>
      ))}
    </article>
  );
}
