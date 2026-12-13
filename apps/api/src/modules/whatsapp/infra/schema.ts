/** WhatsApp booking and Narad ji (ADR-048). */
import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "../../identity/infra/schema.js";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** A WhatsApp number linked to an account after the person proved the email with a code. */
export const whatsappLinks = pgTable(
  "whatsapp_links",
  {
    waId: text("wa_id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    linkedAt: ts("linked_at").notNull().defaultNow(),
  },
  (t) => [index("whatsapp_links_user_idx").on(t.userId)],
);

/** Where each chat is in the booking conversation; forgotten after a day of silence. */
export const whatsappSessions = pgTable("whatsapp_sessions", {
  waId: text("wa_id").primaryKey(),
  locale: text("locale").notNull().default("en"),
  state: jsonb("state").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** Message ids already handled (Meta may deliver a webhook more than once); kept 7 days. */
export const whatsappInbound = pgTable(
  "whatsapp_inbound",
  {
    messageId: text("message_id").primaryKey(),
    receivedAt: ts("received_at").notNull().defaultNow(),
  },
  (t) => [index("whatsapp_inbound_received_idx").on(t.receivedAt)],
);
