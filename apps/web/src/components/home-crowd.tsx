import Link from "next/link";
import type { CurrentCrowd, TempleSummary, ZoneCrowd } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { VigilanceChip } from "@/components/vigilance";
import { formatClock, minutesSince } from "@/lib/format";
import { getI18n } from "@/lib/i18n";

export interface FreshCrowd {
  temple: TempleSummary;
  zone: ZoneCrowd;
  crowd: CurrentCrowd;
}

/**
 * Home page crowd panel. Shows one temple's fresh whole-temple reading with its data class, time, age and
 * confidence (ADR-017), and says plainly when the figures are simulated demo data. With no fresh reading it
 * says so instead of showing anything.
 */
export async function HomeCrowd({ fresh, others }: { fresh: FreshCrowd | null; others: TempleSummary[] }) {
  const { t, lp, locale } = await getI18n();
  const contentLang = locale === "en" ? undefined : "en";
  const basis = fresh ? (fresh.zone.wait ?? fresh.zone.level) : null;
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
              {fresh.zone.level && (
                <div className="flex flex-col gap-1.5">
                  <dt className="text-xs text-on-primary/85">{t("web.crowdLevel")}</dt>
                  <dd className="font-serif text-2xl leading-none">
                    {t(`crowd.level.${fresh.zone.level.value}` as MessageKey)}
                  </dd>
                </div>
              )}
              {fresh.zone.wait && (
                <div className="flex flex-col gap-1.5">
                  <dt className="text-xs text-on-primary/85">{t("crowd.wait")}</dt>
                  <dd className="font-serif text-2xl leading-none">
                    {fresh.zone.wait.value.min === fresh.zone.wait.value.max
                      ? t("crowd.waitExact", { min: fresh.zone.wait.value.min })
                      : t("crowd.waitRange", fresh.zone.wait.value)}
                  </dd>
                </div>
              )}
            </dl>
            {fresh.zone.vigilance && (
              <div>
                <VigilanceChip v={fresh.zone.vigilance} />
              </div>
            )}
            <p className="text-sm text-on-primary/90" data-data-class={basis.dataClass}>
              <span className="font-semibold">{t(`crowd.class.${basis.dataClass}` as MessageKey)}</span>
              {" · "}
              {t("crowd.asOf", { time: formatClock(basis.asOf, locale), ago: age(basis.asOf) })}
              {basis.confidence !== undefined && (
                <>
                  {" · "}
                  {t("crowd.confidence", { percent: Math.round(basis.confidence * 100) })}
                </>
              )}
            </p>
            {basis.dataClass === "SIMULATED" && (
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
