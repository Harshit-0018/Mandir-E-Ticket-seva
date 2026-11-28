import type { INestApplicationContext } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { DRIZZLE, type Database } from "../infra/database/database.module.js";
import type { Principal } from "../common/auth/principal.js";
import { ContentService } from "../modules/catalog/index.js";
import { TenancyService } from "../modules/tenancy/index.js";
import { temples } from "../modules/tenancy/infra/schema.js";
import { DEMO_TEMPLES } from "./demo-content.js";

/**
 * Creates the demo temples through the real workflow (create → draft → submit → approve),
 * so validation, audit entries and the publish projection apply exactly as in production.
 * Idempotent: temples whose slug already exists are skipped.
 */
export async function seedDemoTemples(app: INestApplicationContext, actor: Principal): Promise<string[]> {
  const db = app.get<Database>(DRIZZLE);
  const tenancy = app.get(TenancyService);
  const content = app.get(ContentService);
  const created: string[] = [];
  for (const demo of DEMO_TEMPLES) {
    const [existing] = await db.select({ id: temples.id }).from(temples).where(eq(temples.slug, demo.slug));
    if (existing) continue;
    const temple = await tenancy.createTemple(actor, {
      slug: demo.slug,
      name: demo.name,
      bookingMode: "DEMO",
    });
    await content.saveDraft(temple.id, actor, demo.content as Record<string, unknown>);
    const state = await content.submit(temple.id, actor);
    await content.review(state.working!.id, actor, { decision: "approve", comment: "Demo seed" });
    created.push(demo.slug);
  }
  return created;
}
