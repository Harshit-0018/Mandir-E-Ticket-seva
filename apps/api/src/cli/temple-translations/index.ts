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
