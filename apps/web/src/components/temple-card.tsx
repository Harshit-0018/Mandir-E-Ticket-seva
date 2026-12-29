import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import type { TempleSummary } from "@mds/contracts";
import { CrowdPill } from "@/components/crowd-pill";
import { TempleMark } from "@/components/temple-mark";
import { deityName } from "@mds/i18n";
import { getI18n } from "@/lib/i18n";
import { stateName } from "@/lib/locale";

/**
 * Temple result card: photo (4:3, or a quiet drawing when there is none), place, name, deities, a short
 * description and, where it exists, the crowd reading with its label. The whole card is one link.
 */
export async function TempleCard({
  temple,
  headingLevel = 3,
  layout = "grid",
}: {
  temple: TempleSummary;
  headingLevel?: 2 | 3;
  layout?: "grid" | "list";
}) {
  const list = layout === "list";
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const { t, lp, locale } = await getI18n();
  // Temple content is English-only for now; mark it so screen readers pronounce it correctly.
  // Mark English text inside a Hindi/Tamil/Telugu page (temples whose texts are not translated).
  const contentLang = temple.textsLocale === locale ? undefined : "en";
  const media = `relative shrink-0 overflow-hidden bg-surface-muted ${list ? "aspect-[4/3] sm:aspect-auto sm:w-64" : "aspect-[4/3]"}`;
  return (
    <article
      className={`group relative flex h-full overflow-hidden rounded-lg border border-border bg-surface transition-colors hover:border-primary/50 focus-within:border-primary ${list ? "flex-col sm:flex-row" : "flex-col"}`}
    >
      {temple.image ? (
        <div className={media}>
          <Image
            src={temple.image.url}
            alt={temple.image.alt}
            fill
            sizes={
              list
                ? "(min-width: 640px) 16rem, 100vw"
                : "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            }
            className="object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
          />
        </div>
      ) : (
        <div aria-hidden="true" className={`${media} flex items-center justify-center`}>
          <TempleMark size={44} className="text-text-muted/60" />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1.5 p-4 sm:p-5">
        <p className="text-xs font-semibold tracking-[0.08em] text-text-muted uppercase">
          {temple.city}, {stateName(temple.stateCode, locale)}
          {temple.distanceKm !== null && (
            <span className="tracking-normal normal-case">
              {" · "}
              {t("search.kmAway", { km: temple.distanceKm.toFixed(1) })}
            </span>
          )}
        </p>
        <Heading className="font-serif text-xl leading-snug">
          <Link
            prefetch={false}
            href={lp(`/temples/${temple.slug}`)}
            lang={contentLang}
            className="after:absolute after:inset-0 group-hover:text-primary focus:outline-none"
          >
            {temple.name}
          </Link>
        </Heading>
        {temple.deities.length > 0 && (
          <p className="text-sm text-text-muted">
            {temple.deities
              .slice(0, 3)
              .map((x) => deityName(x, locale))
              .join(" · ")}
          </p>
        )}
        <p className="line-clamp-2 text-sm leading-relaxed" lang={contentLang}>
          {temple.shortDescription}
        </p>
        <div className="mt-auto flex flex-col gap-2 pt-2">
          {temple.bookingMode === "DEMO" && (
            <p className="text-sm font-medium text-warning">{t("search.demoBadge")}</p>
          )}
          <Suspense fallback={null}>
            <CrowdPill slug={temple.slug} />
          </Suspense>
        </div>
      </div>
    </article>
  );
}
