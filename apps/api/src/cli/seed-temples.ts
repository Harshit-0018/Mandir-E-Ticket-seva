import type { INestApplicationContext } from "@nestjs/common";
import { eq } from "drizzle-orm";
import type { Principal } from "../common/auth/principal.js";
import { DRIZZLE, type Database } from "../infra/database/database.module.js";
import { ContentService } from "../modules/catalog/index.js";
import { TenancyService } from "../modules/tenancy/index.js";
import { temples } from "../modules/tenancy/infra/schema.js";
import { mediaFor } from "./real-temple-photos.js";
import { ALL_REAL_TEMPLES } from "./more-temples.js";

/**
 * Publishes the real temples (the founder-verified 15, then the team-researched batch in more-temples.ts)
 * through the normal workflow (create → draft → submit → approve),
 * so validation (provenance on every section, booking-mode link rules), audit and the public projection apply
 * exactly as for any temple. Idempotent: temples whose slug exists keep their content (edit them in the console),
 * except that a published temple with no photo gets one reviewed revision adding its Commons photo.
 */
export async function seedRealTemples(app: INestApplicationContext, actor: Principal): Promise<string[]> {
  const db = app.get<Database>(DRIZZLE);
  const tenancy = app.get(TenancyService);
  const content = app.get(ContentService);
  const created: string[] = [];
  for (const t of ALL_REAL_TEMPLES) {
    const [existing] = await db.select({ id: temples.id }).from(temples).where(eq(temples.slug, t.slug));
    if (existing) {
      if (await addMissingPhoto(content, existing.id, actor, t.slug)) created.push(`${t.slug} (photo)`);
      continue;
    }
    const temple = await tenancy.createTemple(actor, {
      slug: t.slug,
      name: t.name,
      bookingMode: t.bookingMode,
    });
    await content.saveDraft(temple.id, actor, { ...t.content, media: mediaFor(t.slug) } as Record<
      string,
      unknown
    >);
    const state = await content.submit(temple.id, actor);
    await content.review(state.working!.id, actor, {
      decision: "approve",
      comment: t.reviewComment ?? "Founder-verified content (15-temple sheet, 3 Dec 2026)",
    });
    created.push(t.slug);
  }
  return created;
}

/** Adds the temple's photo as a new revision when the published content has none and nobody is editing it. */
async function addMissingPhoto(content: ContentService, templeId: string, actor: Principal, slug: string) {
  const media = mediaFor(slug);
  const state = await content.getState(templeId);
  const doc = state.published?.document as { media?: unknown[] } | undefined;
  if (!media.length || !doc || state.working || (doc.media?.length ?? 0) > 0) return false;
  await content.saveDraft(templeId, actor, { ...doc, media } as Record<string, unknown>);
  const submitted = await content.submit(templeId, actor);
  await content.review(submitted.working!.id, actor, {
    decision: "approve",
    comment: "Added a freely licensed Wikimedia Commons photo with credit (4 Dec 2026)",
  });
  return true;
}
