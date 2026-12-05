import { z } from "zod";
import { StateCode } from "./catalog.js";
import { SupportedLocale } from "./domain-enums.js";

/**
 * Festival calendar (R3, ADR-039). Hindu festival dates follow a panchang computed for one place; they can
 * differ by a day elsewhere, so every entry says how its date was obtained and where it came from.
 */
export const FestivalKind = z.enum(["NATIONAL", "REGIONAL", "TEMPLE"]);
export type FestivalKind = z.infer<typeof FestivalKind>;

/**
 * PANCHANG: calculated by a published panchang. ANNOUNCED: announced by the temple or its authority.
 * EXPECTED: follows the usual yearly pattern; the temple has not announced it yet.
 */
export const DateBasis = z.enum(["PANCHANG", "ANNOUNCED", "EXPECTED"]);
export type DateBasis = z.infer<typeof DateBasis>;

export const FestivalYears = [2026, 2027, 2028] as const;

export const FestivalQuery = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  /** Only festivals linked to this temple. */
  temple: z
    .string()
    .regex(/^[a-z0-9-]{1,120}$/)
    .optional(),
  locale: SupportedLocale.default("en"),
  limit: z.coerce.number().int().min(1).max(200).default(200),
});
export type FestivalQuery = z.infer<typeof FestivalQuery>;

export const FestivalTempleLink = z.object({
  slug: z.string(),
  name: z.string(),
  /** Why this festival matters at this temple. */
  note: z.string(),
});
export type FestivalTempleLink = z.infer<typeof FestivalTempleLink>;

export const Festival = z.object({
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  /** The name in the other language (Hindi on English pages and vice versa), to help recognition. */
  altName: z.string(),
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  kind: FestivalKind,
  regions: z.array(StateCode),
  description: z.string(),
  /** Major pilgrimage day: temples linked to it are usually much busier. General guidance, not a forecast. */
  busy: z.boolean(),
  dateBasis: DateBasis,
  dateNote: z.string().nullable(),
  source: z.object({ title: z.string(), url: z.url() }),
  verifiedAt: z.iso.date(),
  temples: z.array(FestivalTempleLink),
});
export type Festival = z.infer<typeof Festival>;

export const FestivalList = z.object({
  items: z.array(Festival),
  /** Where the panchang dates are calculated for. */
  calculatedFor: z.string(),
});
export type FestivalList = z.infer<typeof FestivalList>;
