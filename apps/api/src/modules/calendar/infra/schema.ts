/**
 * Festival calendar (R3, ADR-039). Platform-wide reference data: one row per festival occurrence, plus the
 * temples where a festival is a major occasion (linked by festival key, so a link applies to every year).
 */
import { sql } from "drizzle-orm";
import { boolean, check, date, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const festivals = pgTable(
  "festivals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** e.g. "diwali-2026"; stable for idempotent loading. */
    slug: text("slug").notNull().unique(),
    /** e.g. "diwali"; the same festival in every year. */
    key: text("key").notNull(),
    nameEn: text("name_en").notNull(),
    nameHi: text("name_hi").notNull(),
    /** Tamil (R2); null falls back to English. */
    nameTa: text("name_ta"),
    /** Telugu (R4); null falls back to English. */
    nameTe: text("name_te"),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    kind: text("kind").notNull(),
    regions: text("regions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    descriptionEn: text("description_en").notNull(),
    descriptionHi: text("description_hi").notNull(),
    descriptionTa: text("description_ta"),
    descriptionTe: text("description_te"),
    busy: boolean("busy").notNull().default(false),
    dateBasis: text("date_basis").notNull(),
    dateNoteEn: text("date_note_en"),
    dateNoteHi: text("date_note_hi"),
    dateNoteTa: text("date_note_ta"),
    dateNoteTe: text("date_note_te"),
    sourceTitle: text("source_title").notNull(),
    sourceUrl: text("source_url").notNull(),
    verifiedAt: date("verified_at").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("festivals_dates_ck", sql`${t.endsOn} >= ${t.startsOn} and ${t.endsOn} - ${t.startsOn} <= 15`),
    check("festivals_kind_ck", sql`${t.kind} in ('NATIONAL','REGIONAL','TEMPLE')`),
    check("festivals_basis_ck", sql`${t.dateBasis} in ('PANCHANG','ANNOUNCED','EXPECTED')`),
    check("festivals_source_ck", sql`${t.sourceUrl} like 'https://%'`),
    check("festivals_key_ck", sql`${t.key} ~ '^[a-z0-9-]{1,60}$'`),
    index("festivals_dates_idx").on(t.startsOn),
    index("festivals_key_idx").on(t.key),
  ],
);

export const festivalTemples = pgTable(
  "festival_temples",
  {
    festivalKey: text("festival_key").notNull(),
    templeSlug: text("temple_slug").notNull(),
    noteEn: text("note_en").notNull(),
    noteHi: text("note_hi").notNull(),
    noteTa: text("note_ta"),
    noteTe: text("note_te"),
  },
  (t) => [
    primaryKey({ columns: [t.festivalKey, t.templeSlug] }),
    index("festival_temples_slug_idx").on(t.templeSlug),
  ],
);
