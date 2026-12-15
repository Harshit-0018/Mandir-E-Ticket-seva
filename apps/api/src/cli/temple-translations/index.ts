import type { TempleTexts } from "@mds/contracts";
import { HI } from "./hi.js";
import { TA } from "./ta.js";
import { TE } from "./te.js";

export type TranslatedLocale = "hi" | "ta" | "te";

/** Machine translations of the real temples' texts by language and slug (ADR-053); reviewed by people later. */
export const TEMPLE_TRANSLATIONS: Record<TranslatedLocale, Record<string, TempleTexts>> = {
  hi: HI,
  ta: TA,
  te: TE,
};

/**
 * Languages whose temple translations native speakers have checked (founder, 15 Dec 2026: Tamil and Telugu
 * reviewed). Their text here is published as REVIEWED; Hindi stays MACHINE until it is checked.
 */
export const REVIEWED_LOCALES: readonly TranslatedLocale[] = ["ta", "te"];
