import type { Translator } from "@mds/i18n";

/** "25–40 min", or "40 min" when the range is a single figure. */
export function waitText(t: Translator, w: { min: number; max: number }): string {
  return w.min === w.max
    ? t("crowd.waitExact", { min: w.min })
    : t("outlook.waitRange", { min: w.min, max: w.max });
}
