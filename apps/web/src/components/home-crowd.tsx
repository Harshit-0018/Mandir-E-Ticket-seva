import Link from "next/link";
import type { CrowdOutlook, TempleSummary } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { formatClock, formatTime, minutesSince } from "@/lib/format";
import { waitText } from "@/lib/outlook";
import { getI18n } from "@/lib/i18n";

export interface FreshCrowd {
  temple: TempleSummary;
  outlook: CrowdOutlook;
}

/**
 * Home page crowd panel. Shows one temple's fresh whole-temple reading with its data class, time, age and
 * confidence (ADR-017), and says plainly when the figures are simulated demo data. With no fresh reading it
 * says so instead of showing anything.
 */
export async function HomeCrowd({ fresh, others }: { fresh: FreshCrowd | null; others: TempleSummary[] }) {
  const { t, lp, locale } = await getI18n();
  const contentLang = locale === "en" ? undefined : "en";
  const n = fresh?.outlook.now;
  const basis = n && n.asOf ? { asOf: n.asOf, source: n.source } : null;
  const now = Date.now();
  const age = (iso: string) => {
    const m = minutesSince(iso, now);
    if (m < 1) return t("crowd.justNow");
    if (m < 120) return t("crowd.minutesAgo", { minutes: m });
    return t("crowd.hoursAgo", { hours: Math.floor(m / 60) });
  };

  return (
    <section
      aria-labelledby="crowd-heading"
      className="flex h-full flex-col gap-5 rounded-lg bg-primary p-6 text-on-primary sm:p-7"
    >
      <div className="flex flex-col gap-2">
        <p className="text-xs font-semibold tracking-[0.12em] text-on-primary/85 uppercase">
          {t("web.crowdEyebrow")}
        </p>
        <h2 id="crowd-heading" className="text-3xl leading-tight">
          {t("web.crowdTitle")}
        </h2>
      </div>

      {fresh && basis ? (
        <>
          <div className="flex flex-col gap-4 border-t border-on-primary/25 pt-5">
            <div>
              <Link
                href={lp(`/temples/${fresh.temple.slug}?tab=crowd`)}
                lang={contentLang}
                className="font-serif text-xl underline-offset-4 hover:underline focus-visible:outline-on-primary"
              >
                {fresh.temple.name}
              </Link>
              <p className="text-sm text-on-primary/85">{fresh.temple.city}</p>
            </div>
            <dl className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs text-on-primary/85">{t("outlook.current")}</dt>
                <dd className="font-serif text-2xl leading-none">
                  {t(`outlook.level.${n!.level}` as MessageKey)}
                </dd>
              </div>
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs text-on-primary/85">{t("outlook.wait")}</dt>
                <dd className="font-serif text-2xl leading-none">
                  {n!.wait ? waitText(t, n!.wait) : t("outlook.waitUnknown")}
                </dd>
              </div>
            </dl>
            {fresh.outlook.bestWindow && fresh.outlook.bestWindow.date === fresh.outlook.date && (
              <p className="text-sm">
                {t("outlook.best")}:{" "}
                <span className="font-semibold">{formatTime(fresh.outlook.bestWindow.from)}</span>
              </p>
            )}
            <p className="text-sm text-on-primary/90" data-source={basis.source}>
              <span className="font-semibold">{t(`outlook.source.${basis.source}` as MessageKey)}</span>
              {" · "}
              {t("crowd.asOf", { time: formatClock(basis.asOf, locale), ago: age(basis.asOf) })}
            </p>
            {basis.source === "SIMULATED" && (
              <p className="rounded-md bg-background px-4 py-3 text-sm text-text">
                {t("web.crowdSimulatedNote")}
              </p>
            )}
          </div>
          <div className="mt-auto flex flex-col gap-4">
            <Link
              href={lp(`/temples/${fresh.temple.slug}/best-time-to-visit`)}
              className="inline-flex min-h-12 items-center justify-center rounded-md bg-background px-5 font-semibold text-primary transition-colors hover:bg-surface"
            >
              {t("web.crowdCta")}
            </Link>
            {others.length > 0 && (
              <p className="text-sm text-on-primary/85">
                {t("web.crowdAlso")}{" "}
                {others.map((o, i) => (
                  <span key={o.id}>
                    {i > 0 && ", "}
                    <Link
                      href={lp(`/temples/${o.slug}?tab=crowd`)}
                      lang={contentLang}
                      className="text-on-primary underline underline-offset-4 focus-visible:outline-on-primary"
                    >
                      {o.name}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col gap-5 border-t border-on-primary/25 pt-5">
          <p className="text-on-primary/90">{t("web.crowdBody")}</p>
          <p className="text-sm text-on-primary/85">{t("web.crowdEmpty")}</p>
          <Link
            href={lp("/temples")}
            className="mt-auto inline-flex min-h-12 items-center justify-center rounded-md bg-background px-5 font-semibold text-primary transition-colors hover:bg-surface"
          >
            {t("web.viewAll")}
          </Link>
        </div>
      )}
    </section>
  );
}
