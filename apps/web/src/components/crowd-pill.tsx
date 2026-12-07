import type { MessageKey } from "@mds/i18n";
import { VigilanceChip } from "@/components/vigilance";
import { getCurrentCrowd } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n";

/**
 * Small crowd status on a temple card: the warning colour in words, where it comes from and how old it is
 * (ADR-017). Shown only when the temple has a fresh whole-temple reading; otherwise nothing — we never guess.
 */
export async function CrowdPill({ slug }: { slug: string }) {
  const [crowd, { t }] = await Promise.all([getCurrentCrowd(slug), getI18n()]);
  const zone = crowd?.zones.find((z) => z.gateId === null);
  const basis = zone?.wait ?? zone?.level;
  if (!zone?.vigilance || !basis || basis.stale) return null;
  const mins = Math.max(0, Math.floor((Date.now() - new Date(basis.asOf).getTime()) / 60_000));
  const age =
    mins < 1
      ? t("crowd.justNow")
      : mins < 120
        ? t("crowd.minutesAgo", { minutes: mins })
        : t("crowd.hoursAgo", { hours: Math.floor(mins / 60) });
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <VigilanceChip v={zone.vigilance} short />
      <span className="text-xs text-text-muted" data-data-class={basis.dataClass}>
        {t(`crowd.class.${basis.dataClass}` as MessageKey)} · {age}
      </span>
    </span>
  );
}
