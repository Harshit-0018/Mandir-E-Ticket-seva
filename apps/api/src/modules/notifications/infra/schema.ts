/**
 * Push notification devices (R2, ADR-041). One row per phone that asked for notifications; a phone signed in
 * to another account moves to that account. Rows go with the user (account deletion) and when Expo reports the
 * app was uninstalled.
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "../../identity/infra/schema.js";

export const pushDevices = pgTable(
  "push_devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Expo push token, e.g. ExponentPushToken[xxxxxxxx]. */
    token: text("token").notNull(),
    platform: text("platform").notNull(),
    /** The app's language when it registered; notifications are written in it. */
    locale: text("locale").notNull().default("en"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("push_devices_token_uq").on(t.token),
    index("push_devices_user_idx").on(t.userId),
    check("push_devices_platform_ck", sql`${t.platform} in ('android','ios')`),
    check("push_devices_locale_ck", sql`${t.locale} in ('en','hi','ta','te')`),
    check("push_devices_token_ck", sql`${t.token} ~ '^Expo(nent)?PushToken\\[[A-Za-z0-9_-]{10,200}\\]$'`),
  ],
);
