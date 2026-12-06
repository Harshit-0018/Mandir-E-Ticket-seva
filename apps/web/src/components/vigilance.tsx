"use client";

import type { Vigilance } from "@mds/contracts";
import type { MessageKey, Translator } from "@mds/i18n";
import { useT } from "@/lib/i18n-client";

/**
 * The four-colour crowd warning scale (R3, ADR-042): Green / Yellow / Orange / Red, as used by India's weather
 * and disaster services. Colour is never the only cue: every chip states the colour and its meaning in words,
 * and carries a distinct shape (WCAG 1.4.1).
 */
export const VIG_FILL: Record<Vigilance, string> = {
  GREEN: "bg-vig-green text-on-vig-green",
  YELLOW: "bg-vig-yellow text-on-vig-yellow",
  ORANGE: "bg-vig-orange text-on-vig-orange",
  RED: "bg-vig-red text-on-vig-red",
};
/** Left edge of tiles and alert cards. */
export const VIG_EDGE: Record<Vigilance, string> = {
  GREEN: "border-l-vig-green",
  YELLOW: "border-l-vig-yellow",
  ORANGE: "border-l-vig-orange",
  RED: "border-l-vig-red",
};
/** Soft tint behind alert cards, light enough for body text in every theme. */
export const VIG_TINT: Record<Vigilance, string> = {
  GREEN: "bg-vig-green/10",
  YELLOW: "bg-vig-yellow/15",
  ORANGE: "bg-vig-orange/15",
  RED: "bg-vig-red/10",
};
const SHAPE: Record<Vigilance, string> = { GREEN: "●", YELLOW: "▲", ORANGE: "◆", RED: "■" };

export function vigilanceLabel(t: Translator, v: Vigilance): string {
  return t("crowd.vigLabel", {
    colour: t(`crowd.vig.${v}` as MessageKey),
    meaning: t(`crowd.vigMeaning.${v}` as MessageKey),
  });
}

/** "◆ Orange: Very busy: allow extra time" as a solid chip; `short` shows only the colour word. */
export function VigilanceChip({
  v,
  short = false,
  className = "",
}: {
  v: Vigilance;
  short?: boolean;
  className?: string;
}) {
  const t = useT();
  const full = vigilanceLabel(t, v);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${VIG_FILL[v]} ${className}`}
      data-vigilance={v}
      title={short ? full : undefined}
    >
      <span aria-hidden="true">{SHAPE[v]}</span>
      {short ? (
        <>
          <span aria-hidden="true">{t(`crowd.vig.${v}` as MessageKey)}</span>
          <span className="sr-only">{full}</span>
        </>
      ) : (
        full
      )}
    </span>
  );
}

/** The whole scale, as a legend. */
export function VigilanceLegend() {
  const t = useT();
  return (
    <figure className="mt-3">
      <figcaption className="text-xs text-text-muted">{t("crowd.scale")}</figcaption>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {(["GREEN", "YELLOW", "ORANGE", "RED"] as const).map((v) => (
          <li key={v}>
            <VigilanceChip v={v} />
          </li>
        ))}
      </ul>
    </figure>
  );
}
