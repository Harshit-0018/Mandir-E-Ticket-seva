import { Inject, Injectable } from "@nestjs/common";
import {
  BookingMode,
  type CatalogFacets,
  INDIAN_STATES,
  type PublicTempleProfile,
  StateCode,
  type SupportedLocale,
  TempleContentDocument,
  type TempleSearchQuery,
  type TempleSearchResult,
  type TempleSummary,
} from "@mds/contracts";
import { sql, type SQL } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { normaliseSearchText } from "../domain/content-rules.js";

interface SummaryRow extends Record<string, unknown> {
  id: string;
  slug: string;
  booking_mode: string;
  card_text: TempleContentDocument["texts"]["en"];
  localized: boolean;
  media: TempleContentDocument["media"];
  city: string;
  district: string;
  state_code: string;
  deities: string[];
  distance_m: number | null;
  total: number;
}

const PUBLIC = sql`t.status = 'ACTIVE' AND t.directory_visible`;

// Only transfer one translation and the media list for cards. Leave full profiles unchanged.
function cardFields(locale: SupportedLocale) {
  const requested = sql`p.document->'texts'->${locale}::text`;
  return sql`coalesce(${requested},p.document->'texts'->'en') as card_text,
             ${requested} is not null as localized, p.document->'media' as media`;
}

function summarise(r: SummaryRow, locale: SupportedLocale): TempleSummary {
  const textsLocale = r.localized ? locale : "en";
  const texts = r.card_text;
  const img = r.media.find((m) => m.primary) ?? r.media[0];
  return {
    id: r.id,
    slug: r.slug,
    name: texts.name,
    shortDescription: texts.shortDescription,
    textsLocale,
    // Place names in the page language when the temple has them (ADR-053).
    city: texts.place?.city ?? r.city,
    district: texts.place?.district ?? r.district,
    stateCode: StateCode.parse(r.state_code),
    deities: r.deities,
    bookingMode: BookingMode.parse(r.booking_mode),
    image: img ? { url: img.url, alt: img.alt } : null,
    distanceKm:
      r.distance_m === null || r.distance_m === undefined ? null : Math.round(r.distance_m / 100) / 10,
  };
}

@Injectable()
export class CatalogQueryService {
  // Public documents only. SQL still enforces visibility and checks the row version on every read.
  private readonly documents = new Map<string, { version: string; content: TempleContentDocument }>();
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async search(q: TempleSearchQuery): Promise<TempleSearchResult> {
    const where: SQL[] = [PUBLIC];
    let rank: SQL = sql`0`;
    let distance: SQL = sql`null::float8`;

    if (q.q) {
      const term = normaliseSearchText(q.q);
      // Trigram word similarity tolerates typos ("ganesh mandr"); ILIKE catches exact fragments.
      where.push(
        sql`(word_similarity(${term}, p.search_text) >= 0.35 or p.search_text ilike ${"%" + term + "%"})`,
      );
      rank = sql`word_similarity(${term}, p.search_text)`;
    }
    if (q.state) where.push(sql`p.state_code = ${q.state}`);
    if (q.deity)
      where.push(sql`exists (select 1 from unnest(p.deities) d where lower(d) = lower(${q.deity}))`);
    if (q.bookingMode) where.push(sql`t.booking_mode = ${q.bookingMode}`);
    if (q.near) {
      const [lat, lng] = q.near.split(",").map(Number) as [number, number];
      const point = sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`;
      where.push(sql`ST_DWithin(p.location, ${point}, ${q.radiusKm * 1000})`);
      distance = sql`ST_Distance(p.location, ${point})`;
    }

    // Browsing without a query lists real temples before the fictional demonstration ones.
    const order = q.near
      ? sql`distance_m asc`
      : q.q
        ? sql`rank desc, t.name asc`
        : sql`(t.booking_mode = 'DEMO') asc, t.name asc`;
    const offset = (q.page - 1) * q.pageSize;
    const rows = await this.db.execute<SummaryRow>(sql`
      select t.id, t.slug, t.booking_mode, ${cardFields(q.locale)}, p.city, p.district, p.state_code, p.deities,
             ${distance} as distance_m, ${rank} as rank, count(*) over()::int as total
        from temple_profiles p
        join temples t on t.id = p.temple_id
       where ${sql.join(where, sql` and `)}
       order by ${order}, t.slug asc
       limit ${q.pageSize} offset ${offset}`);

    return {
      items: rows.map((r) => summarise(r, q.locale)),
      total: rows[0]?.total ?? 0,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  async profile(slug: string, locale: SupportedLocale): Promise<PublicTempleProfile> {
    const cached = this.documents.get(slug);
    const version = sql`p.revision_id::text || ':' || p.xmin::text`;
    const [row] = await this.db.execute<{
      id: string;
      slug: string;
      booking_mode: string;
      version: string;
      document: unknown;
      published_at: Date;
    }>(sql`
      select t.id, t.slug, t.booking_mode, ${version} as version,
        case when ${version} = ${cached?.version ?? null} then null else p.document end as document, p.published_at
        from temple_profiles p join temples t on t.id = p.temple_id
       where t.slug = ${slug} and ${PUBLIC}`);
    this.documents.delete(slug);
    if (!row) throw new AppException("NOT_FOUND", 404, "Temple not found");
    const entry =
      cached && cached.version === row.version
        ? cached
        : { version: row.version, content: TempleContentDocument.parse(row.document) };
    this.documents.set(slug, entry);
    if (this.documents.size > 64) this.documents.delete(this.documents.keys().next().value!);
    const content = structuredClone(entry.content);
    const textsLocale = content.texts[locale] ? locale : "en";
    return {
      id: row.id,
      slug: row.slug,
      bookingMode: BookingMode.parse(row.booking_mode),
      locale,
      textsLocale,
      textsMachineTranslated: textsLocale !== "en" && content.translationStatus[textsLocale] === "MACHINE",
      content,
      publishedAt: new Date(row.published_at).toISOString(),
    };
  }

  async nearby(slug: string, locale: SupportedLocale, radiusKm = 50, limit = 6): Promise<TempleSummary[]> {
    const rows = await this.db.execute<SummaryRow>(sql`
      with origin as (
        select p.location, t.id, t.booking_mode from temple_profiles p join temples t on t.id = p.temple_id
         where t.slug = ${slug} and ${PUBLIC})
      select t.id, t.slug, t.booking_mode, ${cardFields(locale)}, p.city, p.district, p.state_code, p.deities,
             ST_Distance(p.location, o.location) as distance_m, 0 as total
        from temple_profiles p
        join temples t on t.id = p.temple_id
        cross join origin o
       where ${PUBLIC} and t.id <> o.id and ST_DWithin(p.location, o.location, ${radiusKm * 1000})
         -- Real temples list only real neighbours; fictional demo temples only each other.
         and (t.booking_mode = 'DEMO') = (o.booking_mode = 'DEMO')
       order by distance_m asc
       limit ${limit}`);
    return rows.map((r) => summarise(r, locale));
  }

  async facets(): Promise<CatalogFacets> {
    // Compute both filter lists in one snapshot and one database round trip.
    const rows = await this.db.execute<{ kind: string; label: string; count: number }>(sql`
      with visible as materialized (
        select p.state_code,p.deities from temple_profiles p join temples t on t.id=p.temple_id
        where ${PUBLIC}
      )
      select 'state' as kind,state_code as label,count(*)::int as count from visible group by state_code
      union all
      (select 'deity', d, count(*)::int from visible,unnest(deities) d
        group by d order by 3 desc,2 asc limit 30)
      order by 3 desc,2 asc`);
    const states = rows.filter((r) => r.kind === "state");
    const deities = rows.filter((r) => r.kind === "deity");
    return {
      states: states.map((s) => {
        const code = StateCode.parse(s.label);
        return { code, name: INDIAN_STATES[code], count: s.count };
      }),
      deities: deities.map((d) => ({ name: d.label, count: d.count })),
      total: states.reduce((n, s) => n + s.count, 0),
    };
  }

  /** Every published temple's slug and names, for finding the temple a question is about (Narad ji). */
  async directory(): Promise<
    { slug: string; nameEn: string; nameHi: string | null; nameTa: string | null; nameTe: string | null }[]
  > {
    const rows = await this.db.execute<{
      slug: string;
      name_en: string;
      name_hi: string | null;
      name_ta: string | null;
      name_te: string | null;
    }>(sql`
      select t.slug, p.document->'texts'->'en'->>'name' as name_en, p.document->'texts'->'hi'->>'name' as name_hi,
             p.document->'texts'->'ta'->>'name' as name_ta,
             p.document->'texts'->'te'->>'name' as name_te
        from temple_profiles p join temples t on t.id = p.temple_id
       where ${PUBLIC} order by t.slug`);
    return rows.map((r) => ({
      slug: r.slug,
      nameEn: r.name_en,
      nameHi: r.name_hi,
      nameTa: r.name_ta,
      nameTe: r.name_te,
    }));
  }

  async sitemap(): Promise<{ items: { slug: string; publishedAt: string }[] }> {
    const rows = await this.db.execute<{ slug: string; published_at: Date }>(sql`
      select t.slug, p.published_at from temple_profiles p join temples t on t.id = p.temple_id
       where ${PUBLIC} and t.booking_mode <> 'DEMO' order by t.slug`);
    return {
      items: rows.map((r) => ({ slug: r.slug, publishedAt: new Date(r.published_at).toISOString() })),
    };
  }
}
