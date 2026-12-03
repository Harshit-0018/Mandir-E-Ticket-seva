import type { INestApplicationContext } from "@nestjs/common";
import { eq } from "drizzle-orm";
import type { Principal } from "../common/auth/principal.js";
import { DRIZZLE, type Database } from "../infra/database/database.module.js";
import { ContentService } from "../modules/catalog/index.js";
import { TenancyService } from "../modules/tenancy/index.js";
import { temples } from "../modules/tenancy/infra/schema.js";
import { REAL_TEMPLES } from "./real-temples.js";

/**
 * Publishes the founder-verified real temples through the normal workflow (create → draft → submit → approve),
 * so validation (provenance on every section, booking-mode link rules), audit and the public projection apply
 * exactly as for any temple. Idempotent: temples whose slug exists are left untouched (edit them in the console).
 */
export async function seedRealTemples(app: INestApplicationContext, actor: Principal): Promise<string[]> {
  const db = app.get<Database>(DRIZZLE);
  const tenancy = app.get(TenancyService);
  const content = app.get(ContentService);
  const created: string[] = [];
  for (const t of REAL_TEMPLES) {
    const [existing] = await db.select({ id: temples.id }).from(temples).where(eq(temples.slug, t.slug));
    if (existing) continue;
    const temple = await tenancy.createTemple(actor, {
      slug: t.slug,
      name: t.name,
      bookingMode: t.bookingMode,
    });
    await content.saveDraft(temple.id, actor, t.content as Record<string, unknown>);
    const state = await content.submit(temple.id, actor);
    await content.review(state.working!.id, actor, {
      decision: "approve",
      comment: "Founder-verified content (15-temple sheet, 3 Dec 2026)",
    });
    created.push(t.slug);
  }
  return created;
}
