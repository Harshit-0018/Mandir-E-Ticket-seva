/**
 * Tenancy tables: the temple tenant registry, platform roles, temple memberships and invitations.
 * Temple *content* (profiles, translations, media) belongs to the catalog module (M2) and references temples.id.
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "../../identity/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

const TEMPLE_ROLES = `'temple_admin','temple_manager','ops_officer','gate_staff','content_editor','viewer'`;

export const temples = pgTable(
  "temples",
  {
    id: uuid("id").primaryKey().defaultRandom(),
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
