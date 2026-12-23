import { Inject, Injectable } from "@nestjs/common";
import type { Festival, FestivalList, FestivalQuery, FestivalRef, SupportedLocale } from "@mds/contracts";
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { templeProfiles } from "../../catalog/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";
import {
  FESTIVAL_DATES,
  FESTIVAL_TEMPLES,
  FESTIVALS,
  PANCHANG_NOTE,
  VERIFIED_AT,
  drik,
} from "../domain/festival-data.js";
import { DATE_NOTES_TA, FESTIVAL_TEMPLE_NOTES_TA, FESTIVALS_TA } from "../domain/festival-data-ta.js";
import { DATE_NOTES_TE, FESTIVAL_TEMPLE_NOTES_TE, FESTIVALS_TE } from "../domain/festival-data-te.js";
import { festivals, festivalTemples } from "../infra/schema.js";

type Row = typeof festivals.$inferSelect;

/** Festival calendar (ADR-039): read side for the website, the app and Narad ji, and idempotent loading. */
@Injectable()
export class FestivalService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async list(q: FestivalQuery): Promise<FestivalList> {
    const where = [
      ...(q.from ? [gte(festivals.endsOn, q.from)] : []),
      ...(q.to ? [lte(festivals.startsOn, q.to)] : []),
      ...(q.temple
        ? [
            inArray(
              festivals.key,
              this.db
                .select({ k: festivalTemples.festivalKey })
                .from(festivalTemples)
                .innerJoin(
                  temples,
                  and(
                    eq(temples.slug, festivalTemples.templeSlug),
                    eq(temples.directoryVisible, true),
                    eq(temples.status, "ACTIVE"),
                  ),
                )
                .where(eq(festivalTemples.templeSlug, q.temple)),
            ),
          ]
        : []),
    ];
    const rows = await this.db
      .select()
      .from(festivals)
      .where(where.length ? and(...where) : undefined)
      .orderBy(asc(festivals.startsOn), asc(festivals.nameEn))
      .limit(q.limit);
    return { items: await this.toDtos(rows, q.locale), calculatedFor: "New Delhi, India" };
  }

  /**
   * Festival occurrences overlapping [from, to] that matter for a temple's crowd: its own festivals and the
   * busy national ones (R3 forecasts and festival-peak warnings). Names in every website language.
   */
  async occurrencesFor(
    templeSlug: string,
    from: string,
    to: string,
  ): Promise<(FestivalRef & { startsOn: string; endsOn: string; busy: boolean })[]> {
    const rows = await this.db
      .select({
        key: festivals.key,
        startsOn: festivals.startsOn,
        endsOn: festivals.endsOn,
        busy: festivals.busy,
        nameEn: festivals.nameEn,
        nameHi: festivals.nameHi,
        nameTa: festivals.nameTa,
        nameTe: festivals.nameTe,
        linked: sql<boolean>`exists (select 1 from ${festivalTemples} ft where ft.festival_key = ${festivals.key} and ft.temple_slug = ${templeSlug})`,
      })
      .from(festivals)
      .where(and(gte(festivals.endsOn, from), lte(festivals.startsOn, to)))
      .orderBy(asc(festivals.startsOn));
    return rows
      .filter((r) => r.linked || r.busy)
      .map((r) => ({
        key: r.key,
        names: { en: r.nameEn, hi: r.nameHi, ta: r.nameTa ?? r.nameEn, te: r.nameTe ?? r.nameEn },
        templeFestival: r.linked,
        startsOn: r.startsOn,
        endsOn: r.endsOn,
        busy: r.busy,
      }));
  }

  /** Festivals whose English or Hindi name or key matches, for Narad ji ("when is Diwali 2027?"). */
  async findByName(text: string, locale: SupportedLocale): Promise<Festival[]> {
    const hay = text.toLowerCase();
    const keys = FESTIVALS.filter((f) =>
      [
        f.key.replace(/-/g, " "),
        f.nameEn.toLowerCase(),
        f.nameHi,
        FESTIVALS_TA[f.key]?.name ?? "",
        FESTIVALS_TE[f.key]?.name ?? "",
        ...aliases(f.key),
      ].some((n) => n.length > 2 && hay.includes(n.toLowerCase().replace(/\s*\(.*\)$/, ""))),
    ).map((f) => f.key);
    if (!keys.length) return [];
    const rows = await this.db
      .select()
      .from(festivals)
      .where(inArray(festivals.key, keys))
      .orderBy(asc(festivals.startsOn));
    return this.toDtos(rows, locale);
  }

  private async toDtos(rows: Row[], locale: SupportedLocale): Promise<Festival[]> {
    if (!rows.length) return [];
    const links = await this.db
      .select({
        festivalKey: festivalTemples.festivalKey,
        slug: festivalTemples.templeSlug,
        name: temples.name,
        noteEn: festivalTemples.noteEn,
        noteHi: festivalTemples.noteHi,
        noteTa: festivalTemples.noteTa,
        noteTe: festivalTemples.noteTe,
      })
      .from(festivalTemples)
      .innerJoin(
        temples,
        and(
          eq(temples.slug, festivalTemples.templeSlug),
          eq(temples.directoryVisible, true),
          eq(temples.status, "ACTIVE"),
        ),
      )
      .innerJoin(templeProfiles, eq(templeProfiles.templeId, temples.id))
      .where(inArray(festivalTemples.festivalKey, [...new Set(rows.map((r) => r.key))]))
      .orderBy(asc(temples.name));
    // Pick the reader's language; Tamil and Telugu fall back to English where a text is missing.
    const pick = (en: string, hi: string, ta: string | null, te: string | null) =>
      locale === "hi" ? hi : locale === "ta" ? (ta ?? en) : locale === "te" ? (te ?? en) : en;
    const pickNote = (en: string | null, hi: string | null, ta: string | null, te: string | null) =>
      locale === "hi" ? hi : locale === "ta" ? (ta ?? en) : locale === "te" ? (te ?? en) : en;
    return rows.map((r) => ({
      id: r.id,
      key: r.key,
      name: pick(r.nameEn, r.nameHi, r.nameTa, r.nameTe),
      // The other well-known name: English for Hindi/Tamil readers, Hindi for English readers.
      altName: locale === "en" ? r.nameHi : r.nameEn,
      startsOn: r.startsOn,
      endsOn: r.endsOn,
      kind: r.kind as Festival["kind"],
      regions: r.regions as Festival["regions"],
      description: pick(r.descriptionEn, r.descriptionHi, r.descriptionTa, r.descriptionTe),
      busy: r.busy,
      dateBasis: r.dateBasis as Festival["dateBasis"],
      dateNote: pickNote(r.dateNoteEn, r.dateNoteHi, r.dateNoteTa, r.dateNoteTe) ?? null,
      source: { title: r.sourceTitle, url: r.sourceUrl },
      verifiedAt: r.verifiedAt,
      temples: links
        .filter((l) => l.festivalKey === r.key)
        .map((l) => ({ slug: l.slug, name: l.name, note: pick(l.noteEn, l.noteHi, l.noteTa, l.noteTe) })),
    }));
  }

  /** Loads the researched calendar (idempotent upsert by slug; links replaced). Returns rows written. */
  async load(): Promise<number> {
    const defs = new Map(FESTIVALS.map((f) => [f.key, f]));
    let n = 0;
    await this.db.transaction(async (tx) => {
      for (const [year, dates] of Object.entries(FESTIVAL_DATES)) {
        for (const d of dates) {
          const f = defs.get(d.key);
          if (!f) throw new Error(`Unknown festival key ${d.key}`);
          const basis = d.dateBasis ?? "PANCHANG";
          const src = d.source ?? drik(Number(year));
          const values = {
            slug: `${d.key}-${d.startsOn.slice(0, 4)}${d.key === "vaikuntha-ekadashi" ? `-${d.startsOn.slice(5, 7)}` : ""}`,
            key: d.key,
            nameEn: f.nameEn,
            nameHi: f.nameHi,
            nameTa: FESTIVALS_TA[d.key]?.name ?? null,
            nameTe: FESTIVALS_TE[d.key]?.name ?? null,
            startsOn: d.startsOn,
            endsOn: d.endsOn ?? d.startsOn,
            kind: f.kind,
            regions: f.regions,
            descriptionEn: f.descriptionEn,
            descriptionHi: f.descriptionHi,
            descriptionTa: FESTIVALS_TA[d.key]?.description ?? null,
            descriptionTe: FESTIVALS_TE[d.key]?.description ?? null,
            busy: f.busy,
            dateBasis: basis,
            dateNoteEn: d.dateNoteEn ?? (basis === "PANCHANG" ? PANCHANG_NOTE.en : null),
            dateNoteHi: d.dateNoteHi ?? (basis === "PANCHANG" ? PANCHANG_NOTE.hi : null),
            dateNoteTa: d.dateNoteTa ?? (basis === "PANCHANG" ? DATE_NOTES_TA.panchang : null),
            dateNoteTe: d.dateNoteTe ?? (basis === "PANCHANG" ? DATE_NOTES_TE.panchang : null),
            sourceTitle: src.title,
            sourceUrl: src.url,
            verifiedAt: VERIFIED_AT,
          };
          await tx
            .insert(festivals)
            .values(values)
            .onConflictDoUpdate({ target: festivals.slug, set: { ...values, updatedAt: sql`now()` } });
          n++;
        }
      }
      await tx.delete(festivalTemples);
      await tx.insert(festivalTemples).values(
        FESTIVAL_TEMPLES.map((l) => ({
          ...l,
          noteTa:
            FESTIVAL_TEMPLE_NOTES_TA[`${l.festivalKey}:${l.templeSlug}`] ??
            FESTIVAL_TEMPLE_NOTES_TA[`${l.festivalKey}:*`] ??
            null,
          noteTe:
            FESTIVAL_TEMPLE_NOTES_TE[`${l.festivalKey}:${l.templeSlug}`] ??
            FESTIVAL_TEMPLE_NOTES_TE[`${l.festivalKey}:*`] ??
            null,
        })),
      );
    });
    return n;
  }
}

/** Everyday names people use (English spellings and Hindi). */
function aliases(key: string): string[] {
  const a: Record<string, string[]> = {
    diwali: ["deepavali", "divali", "दिवाली", "दीवाली", "दीपावली", "தீபாவளி"],
    holi: ["होली"],
    "maha-shivaratri": ["shivratri", "shivaratri", "शिवरात्रि", "சிவராத்திரி"],
    janmashtami: ["janmashtmi", "krishna jayanti", "gokulashtami", "जन्माष्टमी", "கோகுலாஷ்டமி", "ஜெயந்தி"],
    "ganesh-chaturthi": ["ganpati", "vinayaka chaturthi", "गणेश चतुर्थी", "गणपति", "விநாயகர்", "பிள்ளையார்"],
    "sharad-navratri": ["navratri", "navaratri", "नवरात्रि", "नवरात्र", "நவராத்திரி", "கொலு"],
    dussehra: ["dasara", "dashain", "vijayadashami", "दशहरा", "विजयादशमी", "விஜயதசமி", "தசரா"],
    "rath-yatra": ["rathyatra", "ratha yatra", "रथ यात्रा"],
    "chhath-puja": ["chhath", "छठ"],
    "raksha-bandhan": ["rakhi", "राखी", "रक्षाबंधन"],
    "makar-sankranti": ["sankranti", "makara sankranti", "संक्रांति", "मकरविलक्कु", "makaravilakku"],
    "vaikuntha-ekadashi": ["vaikunta ekadasi", "mukkoti", "वैकुंठ", "வைகுண்ட", "சொர்க்க வாசல்"],
    "ambubachi-mela": ["ambubachi", "अम्बुबाची", "अंबुबाची"],
    "ram-navami": ["ramnavami", "rama navami", "रामनवमी"],
    "kartik-purnima": ["dev deepawali", "dev diwali", "देव दीपावली", "கார்த்திகை தீபம்", "கார்த்திகை"],
    "guru-purnima": ["गुरु पूर्णिमा"],
    onam: ["ओणम", "ஓணம்"],
    pongal: ["பொங்க", "thai pongal"],
  };
  return a[key] ?? [];
}
