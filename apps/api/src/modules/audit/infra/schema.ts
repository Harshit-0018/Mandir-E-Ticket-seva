/**
 * Append-only audit log (SECURITY_DESIGN §7). UPDATE, DELETE and TRUNCATE are blocked by triggers
 * created in the migration, so history cannot be rewritten even by application bugs.
 * No foreign keys: entries must survive deletion of the users/temples they mention.
 */
import { desc, sql } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // clock_timestamp(), not now(): several entries written in one transaction keep their real order.
    at: timestamp("at", { withTimezone: true, mode: "date" })
      .notNull()
      .default(sql`clock_timestamp()`),
    actorId: uuid("actor_id"),
    actorEmail: text("actor_email"),
    templeId: uuid("temple_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    before: jsonb("before").$type<Record<string, unknown>>(),
    after: jsonb("after").$type<Record<string, unknown>>(),
    requestId: text("request_id"),
  },
  (t) => [
    index("audit_log_temple_at_idx").on(t.templeId, desc(t.at), desc(t.id)),
    index("audit_log_at_idx").on(desc(t.at), desc(t.id)),
  ],
);
