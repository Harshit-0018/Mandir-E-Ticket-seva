/**
 * Tenancy tables: the temple tenant registry, platform roles, temple memberships and invitations.
 * Temple *content* (profiles, translations, media) belongs to the catalog module (M2) and references temples.id.
 */
import { sql } from "drizzle-orm";
import {
  jsonb,
  boolean,
  check,
  date,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../../identity/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

const TEMPLE_ROLES = `'temple_admin','temple_manager','ops_officer','gate_staff','content_editor','viewer'`;

export const temples = pgTable(
  "temples",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    directoryVisible: boolean("directory_visible").notNull().default(true),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    bookingMode: text("booking_mode").notNull(),
    status: text("status").notNull().default("DRAFT"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "temples_booking_mode_valid",
      sql`${t.bookingMode} in ('NATIVE','EXTERNAL_OFFICIAL','INFO_ONLY','DEMO')`,
    ),
    check("temples_status_valid", sql`${t.status} in ('DRAFT','ACTIVE','SUSPENDED')`),
    check("temples_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const platformRoles = pgTable(
  "platform_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.role] }),
    check(
      "platform_roles_role_valid",
      sql`${t.role} in ('platform_admin','content_reviewer','support_agent')`,
    ),
  ],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("memberships_user_temple_uq").on(t.userId, t.templeId),
    index("memberships_temple_idx").on(t.templeId),
    check("memberships_role_valid", sql.raw(`role in (${TEMPLE_ROLES})`)),
    check("memberships_status_valid", sql`${t.status} in ('ACTIVE','SUSPENDED')`),
  ],
);

export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull(),
    /** SHA-256 of the invitation token; the raw token only ever exists in the email. */
    tokenHash: text("token_hash").notNull().unique(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: ts("expires_at").notNull(),
    acceptedAt: ts("accepted_at"),
    acceptedBy: uuid("accepted_by").references(() => users.id, { onDelete: "set null" }),
    revokedAt: ts("revoked_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    // At most one open invitation per email per temple.
    uniqueIndex("invitations_open_uq")
      .on(t.templeId, t.email)
      .where(sql`accepted_at is null and revoked_at is null`),
    check("invitations_role_valid", sql.raw(`role in (${TEMPLE_ROLES})`)),
    check("invitations_email_lowercase", sql`${t.email} = lower(${t.email})`),
  ],
);

/**
 * Written permission from a temple (ADR-046). A temple can take bookings here (NATIVE) only while it has an
 * active BOOKING authorisation; the database refuses anything else (trigger + mds_temple_booking_authorised()).
 * The signed document itself is kept outside the platform; `documentRef` says where.
 */
export const templeAuthorisations = pgTable(
  "temple_authorisations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeId: uuid("temple_id")
      .notNull()
      .references(() => temples.id, { onDelete: "cascade" }),
    scope: text("scope").notNull(),
    signatoryName: text("signatory_name").notNull(),
    signatoryRole: text("signatory_role").notNull(),
    documentRef: text("document_ref").notNull(),
    signedOn: date("signed_on", { mode: "string" }).notNull(),
    validUntil: date("valid_until", { mode: "string" }),
    notes: text("notes"),
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    recordedAt: ts("recorded_at").notNull().defaultNow(),
    revokedAt: ts("revoked_at"),
    revokedBy: uuid("revoked_by").references(() => users.id, { onDelete: "set null" }),
    revokeReason: text("revoke_reason"),
  },
  (t) => [
    index("temple_authorisations_temple_idx").on(t.templeId, t.scope),
    check("temple_authorisations_scope_valid", sql`${t.scope} in ('BOOKING','CROWD_DATA','CONTENT')`),
    check(
      "temple_authorisations_dates_valid",
      sql`${t.validUntil} is null or ${t.validUntil} >= ${t.signedOn}`,
    ),
    check(
      "temple_authorisations_revoke_complete",
      sql`(${t.revokedAt} is null and ${t.revokeReason} is null) or (${t.revokedAt} is not null and ${t.revokeReason} is not null)`,
    ),
  ],
);

/** "For temples" join requests from the public website (ADR-046). Contact details of a temple official only. */
export const templeJoinRequests = pgTable(
  "temple_join_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templeName: text("temple_name").notNull(),
    city: text("city").notNull(),
    state: text("state").notNull(),
    contactName: text("contact_name").notNull(),
    contactRole: text("contact_role").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    interests: text("interests").array().notNull(),
    message: text("message"),
    locale: text("locale").notNull().default("en"),
    status: text("status").notNull().default("NEW"),
    staffNote: text("staff_note"),
    nextAction: text("next_action"),
    followUpOn: date("follow_up_on"),
    activity: jsonb("activity").notNull().default([]),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    check(
      "join_requests_follow_up_ck",
      sql`(${t.nextAction} is null and ${t.followUpOn} is null) or (${t.status} in ('NEW','CONTACTED') and ${t.nextAction} is not null and ${t.nextAction} in ('CALL','MEETING','DEMO','FOLLOW_UP') and ${t.followUpOn} is not null)`,
    ),
    check(
      "join_requests_activity_ck",
      sql`jsonb_typeof(${t.activity}) = 'array' and jsonb_array_length(${t.activity}) <= 25`,
    ),
    index("temple_join_requests_status_idx").on(t.status, t.createdAt),
    check("temple_join_requests_status_valid", sql`${t.status} in ('NEW','CONTACTED','ONBOARDED','CLOSED')`),
  ],
);
