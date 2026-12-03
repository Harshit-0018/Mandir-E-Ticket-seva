/**
 * Makes an email a temple administrator of every fictional DEMO temple, so the founder can walk through
 * the temple console (schedule, scanner, crowd, reports) in a demo. Never touches real temples.
 * Idempotent; audited. Entrypoint: src/cli/demo-access.main.ts
 */
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import { auditLog } from "../modules/audit/infra/schema.js";
import { users } from "../modules/identity/infra/schema.js";
import { memberships, temples } from "../modules/tenancy/infra/schema.js";

export async function grantDemoAccess(databaseUrl: string, rawEmail: string): Promise<string[]> {
  const email = z.email().parse(rawEmail.trim().toLowerCase());
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  const db = drizzle(sql);
  try {
    return await db.transaction(async (tx) => {
      let [user] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (!user) {
        [user] = await tx
          .insert(users)
          .values({ id: randomUUID(), email, name: "", emailVerified: false })
          .returning({ id: users.id });
      }
      const demo = await tx
        .select({ id: temples.id, slug: temples.slug })
        .from(temples)
        .where(and(eq(temples.bookingMode, "DEMO"), eq(temples.status, "ACTIVE")));
      const granted: string[] = [];
      for (const t of demo) {
        const inserted = await tx
          .insert(memberships)
          .values({ userId: user!.id, templeId: t.id, role: "temple_admin", status: "ACTIVE" })
          .onConflictDoNothing()
          .returning({ id: memberships.id });
        if (inserted.length === 0) continue;
        granted.push(t.slug);
        await tx.insert(auditLog).values({
          actorId: null,
          actorEmail: "cli:demo-access",
          templeId: t.id,
          action: "membership.granted",
          entity: "membership",
          entityId: inserted[0]!.id,
          after: { email, role: "temple_admin", reason: "demo walkthrough" },
        });
      }
      return granted;
    });
  } finally {
    await sql.end({ timeout: 5 });
  }
}
