import { Inject, Injectable } from "@nestjs/common";
import type { Festival, FestivalList, FestivalQuery, SupportedLocale } from "@mds/contracts";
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

  /** Festivals whose English or Hindi name or key matches, for Narad ji ("when is Diwali 2027?"). */
  async findByName(text: string, locale: SupportedLocale): Promise<Festival[]> {
    const hay = text.toLowerCase();
    const keys = FESTIVALS.filter((f) =>
      [f.key.replace(/-/g, " "), f.nameEn.toLowerCase(), f.nameHi, ...aliases(f.key)].some(
        (n) => n.length > 2 && hay.includes(n.toLowerCase().replace(/\s*\(.*\)$/, "")),
      ),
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
      })
      .from(festivalTemples)
      .innerJoin(temples, and(eq(temples.slug, festivalTemples.templeSlug), eq(temples.status, "ACTIVE")))
      .innerJoin(templeProfiles, eq(templeProfiles.templeId, temples.id))
      .where(inArray(festivalTemples.festivalKey, [...new Set(rows.map((r) => r.key))]))
      .orderBy(asc(temples.name));
    const hi = locale === "hi";
    return rows.map((r) => ({
      id: r.id,
      key: r.key,
      name: hi ? r.nameHi : r.nameEn,
      altName: hi ? r.nameEn : r.nameHi,
      startsOn: r.startsOn,
      endsOn: r.endsOn,
      kind: r.kind as Festival["kind"],
      regions: r.regions as Festival["regions"],
      description: hi ? r.descriptionHi : r.descriptionEn,
      busy: r.busy,
      dateBasis: r.dateBasis as Festival["dateBasis"],
      dateNote: (hi ? r.dateNoteHi : r.dateNoteEn) ?? null,
      source: { title: r.sourceTitle, url: r.sourceUrl },
      verifiedAt: r.verifiedAt,
      temples: links
        .filter((l) => l.festivalKey === r.key)
        .map((l) => ({ slug: l.slug, name: l.name, note: hi ? l.noteHi : l.noteEn })),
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
            startsOn: d.startsOn,
            endsOn: d.endsOn ?? d.startsOn,
            kind: f.kind,
            regions: f.regions,
            descriptionEn: f.descriptionEn,
            descriptionHi: f.descriptionHi,
            busy: f.busy,
            dateBasis: basis,
            dateNoteEn: d.dateNoteEn ?? (basis === "PANCHANG" ? PANCHANG_NOTE.en : null),
            dateNoteHi: d.dateNoteHi ?? (basis === "PANCHANG" ? PANCHANG_NOTE.hi : null),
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
      await tx.insert(festivalTemples).values(FESTIVAL_TEMPLES);
    });
    return n;
  }
}

/** Everyday names people use (English spellings and Hindi). */
function aliases(key: string): string[] {
  const a: Record<string, string[]> = {
    diwali: ["deepavali", "divali", "दिवाली", "दीवाली", "दीपावली"],
    holi: ["होली"],
    "maha-shivaratri": ["shivratri", "shivaratri", "शिवरात्रि"],
    janmashtami: ["janmashtmi", "krishna jayanti", "gokulashtami", "जन्माष्टमी"],
    "ganesh-chaturthi": ["ganpati", "vinayaka chaturthi", "गणेश चतुर्थी", "गणपति"],
    "sharad-navratri": ["navratri", "navaratri", "नवरात्रि", "नवरात्र"],
    dussehra: ["dasara", "dashain", "vijayadashami", "दशहरा", "विजयादशमी"],
    "rath-yatra": ["rathyatra", "ratha yatra", "रथ यात्रा"],
    "chhath-puja": ["chhath", "छठ"],
    "raksha-bandhan": ["rakhi", "राखी", "रक्षाबंधन"],
    "makar-sankranti": ["sankranti", "makara sankranti", "संक्रांति", "मकरविलक्कु", "makaravilakku"],
    "vaikuntha-ekadashi": ["vaikunta ekadasi", "mukkoti", "वैकुंठ"],
    "ambubachi-mela": ["ambubachi", "अम्बुबाची", "अंबुबाची"],
    "ram-navami": ["ramnavami", "rama navami", "रामनवमी"],
    "kartik-purnima": ["dev deepawali", "dev diwali", "देव दीपावली"],
    "guru-purnima": ["गुरु पूर्णिमा"],
    onam: ["ओणम"],
  };
  return a[key] ?? [];
}
