/**
 * Transactional outbox (HLD §3): side effects (emails, cache invalidation, crowd recompute) are recorded
 * in the same transaction as the state change and dispatched afterwards by the worker.
 */
import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const outbox = pgTable(
  "outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventType: text("event_type").notNull(),
    aggregateType: text("aggregate_type").notNull(),
    aggregateId: text("aggregate_id").notNull(),
    templeId: uuid("temple_id"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    requestId: text("request_id"),
    createdAt: ts("created_at").notNull().defaultNow(),
    availableAt: ts("available_at").notNull().defaultNow(),
    dispatchedAt: ts("dispatched_at"),
    failedAt: ts("failed_at"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
  },
  (t) => [
    index("outbox_pending_idx")
      .on(t.availableAt)
      .where(sql`dispatched_at is null and failed_at is null`),
  ],
);
