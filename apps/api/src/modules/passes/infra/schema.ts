/** Public halves of pass-signing keys (M5). Private keys never touch the database (ADR-016). */
import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const signingKeys = pgTable(
  "signing_keys",
  {
    kid: text("kid").primaryKey(),
    algorithm: text("algorithm").notNull().default("PASETO-v4.public"),
    /** Raw 32-byte Ed25519 public key, base64url. */
    publicKey: text("public_key").notNull(),
    /** ACTIVE: signs and verifies. RETIRED: verifies passes already issued. REVOKED: rejected. */
    status: text("status").notNull().default("ACTIVE"),
    createdAt: ts("created_at").notNull().defaultNow(),
    retiredAt: ts("retired_at"),
  },
  (t) => [check("signing_keys_status_ck", sql`${t.status} in ('ACTIVE','RETIRED','REVOKED')`)],
);
