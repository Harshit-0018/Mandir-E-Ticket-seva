import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import type { TempleSummary } from "@mds/contracts";
import { Badge } from "@mds/ui-web";
import { CrowdPill } from "@/components/crowd-pill";
import { getI18n } from "@/lib/i18n";
import { stateName } from "@/lib/locale";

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
  const contentLang = locale === "en" ? undefined : "en";
  return (
    <article
      className={`group relative flex h-full overflow-hidden ${list ? "flex-col sm:flex-row" : "flex-col"} rounded-2xl border border-border/70 bg-surface shadow-card transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift focus-within:shadow-lift motion-reduce:transform-none`}
    >
      {temple.image ? (
        <div className={`relative aspect-[16/10] shrink-0 bg-surface-muted ${list ? "sm:w-72" : ""}`}>
          <Image
            src={temple.image.url}
            alt={temple.image.alt}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      ) : (
        <div
          aria-hidden="true"
          className={`flex aspect-[16/10] shrink-0 items-center justify-center bg-brand font-serif text-5xl text-accent ${list ? "sm:w-72" : ""}`}
        >
          ॐ
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap gap-2">
          {temple.bookingMode === "DEMO" && <Badge tone="warning">{t("search.demoBadge")}</Badge>}
          {temple.distanceKm !== null && (
            <Badge>{t("search.kmAway", { km: temple.distanceKm.toFixed(1) })}</Badge>
          )}
        </div>
        <Heading className="font-serif text-xl font-bold leading-snug">
          <Link
            href={lp(`/temples/${temple.slug}`)}
            lang={contentLang}
            className="after:absolute after:inset-0 focus:outline-none"
          >
            {temple.name}
          </Link>
        </Heading>
        <p className="text-sm text-text-muted">
          {temple.city}, {stateName(temple.stateCode, locale)}
        </p>
        <p className="line-clamp-3 text-sm" lang={contentLang}>
          {temple.shortDescription}
        </p>
        <div className="mt-auto pt-1">
          <Suspense fallback={null}>
            <CrowdPill slug={temple.slug} />
          </Suspense>
        </div>
      </div>
    </article>
  );
}
