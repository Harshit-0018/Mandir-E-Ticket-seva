/**
 * Catalog tables (M2). The temple tenant row lives in tenancy; the catalog owns content:
 * revisions under review and the published projection used for search and public pages.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../../identity/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** PostGIS geography(Point, 4326). Written as WKT ("SRID=4326;POINT(lng lat)"), read via ST_Y/ST_X. */
export const geographyPoint = customType<{ data: string; driverData: string }>({
  dataType: () => "geography(Point, 4326)",
});

export const contentRevisions = pgTable(
  "content_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("DRAFT"),
    document: jsonb("document").$type<Record<string, unknown>>().notNull(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    reviewerId: uuid("reviewer_id").references(() => users.id, { onDelete: "set null" }),
    reviewComment: text("review_comment"),
    submittedAt: ts("submitted_at"),
    reviewedAt: ts("reviewed_at"),
    publishedAt: ts("published_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "content_revisions_status_valid",
      sql`${t.status} in ('DRAFT','IN_REVIEW','REJECTED','PUBLISHED','SUPERSEDED')`,
    ),
    // At most one working revision (being edited or reviewed) and one published revision per temple.
    uniqueIndex("content_revisions_one_working_uq")
      .on(t.templeId)
      .where(sql`status in ('DRAFT','IN_REVIEW','REJECTED')`),
    uniqueIndex("content_revisions_one_published_uq")
      .on(t.templeId)
      .where(sql`status = 'PUBLISHED'`),
    index("content_revisions_review_queue_idx")
      .on(t.submittedAt)
      .where(sql`status = 'IN_REVIEW'`),
  ],
);

export const templeProfiles = pgTable(
  "temple_profiles",
  {
    templeId: uuid("temple_id")
      .primaryKey()
      .references(() => temples.id, { onDelete: "cascade" }),
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => contentRevisions.id),
    document: jsonb("document").$type<Record<string, unknown>>().notNull(),
    location: geographyPoint("location").notNull(),
    stateCode: text("state_code").notNull(),
    city: text("city").notNull(),
    district: text("district").notNull(),
    deities: text("deities")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Lower-cased, accent-free text used for trigram search: names (all locales), city, district, deities. */
    searchText: text("search_text").notNull(),
    publishedAt: ts("published_at").notNull(),
  },
  (t) => [
    index("temple_profiles_location_gix").using("gist", t.location),
    index("temple_profiles_search_trgm").using("gin", sql`${t.searchText} gin_trgm_ops`),
    index("temple_profiles_state_idx").on(t.stateCode),
    index("temple_profiles_deities_gin").using("gin", t.deities),
  ],
);

/** Gates get stable ids (referenced by check-ins in M5), synced by key on publish. */
export const templeGates = pgTable(
  "temple_gates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    name: text("name").notNull(),
    location: geographyPoint("location"),
    accessible: boolean("accessible").notNull().default(false),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("temple_gates_temple_key_uq").on(t.templeId, t.key)],
);
