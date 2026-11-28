/**
 * Grants the platform_admin role to an email address, creating the user if needed.
 * Entrypoint: src/cli/bootstrap-admin.main.ts
 * The user then signs in normally with an email OTP.
 */
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { z } from "zod";
import { auditLog } from "../modules/audit/infra/schema.js";
import { users } from "../modules/identity/infra/schema.js";
import { platformRoles } from "../modules/tenancy/infra/schema.js";

export async function bootstrapPlatformAdmin(
  databaseUrl: string,
  rawEmail: string,
): Promise<{ userId: string; created: boolean }> {
  const email = z.email().parse(rawEmail.trim().toLowerCase());
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  const db = drizzle(sql);
  try {
    return await db.transaction(async (tx) => {
      let [user] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      const created = !user;
      if (!user) {
        [user] = await tx
          .insert(users)
          .values({ id: randomUUID(), email, name: "", emailVerified: false })
          .returning({ id: users.id });
      }
      const inserted = await tx
        .insert(platformRoles)
        .values({ userId: user!.id, role: "platform_admin" })
        .onConflictDoNothing()
        .returning();
      if (inserted.length > 0) {
        await tx.insert(auditLog).values({
          actorId: null,
          actorEmail: "cli:bootstrap-admin",
          action: "platform.role_granted",
          entity: "user",
          entityId: user!.id,
          after: { email, role: "platform_admin" },
        });
      }
      return { userId: user!.id, created };
    });
  } finally {
    await sql.end({ timeout: 5 });
  }
}
