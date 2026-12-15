import type { INestApplicationContext } from "@nestjs/common";
import { eq } from "drizzle-orm";
import type { Principal } from "../common/auth/principal.js";
import { DRIZZLE, type Database } from "../infra/database/database.module.js";
import { ContentService } from "../modules/catalog/index.js";
import { TenancyService } from "../modules/tenancy/index.js";
import { temples } from "../modules/tenancy/infra/schema.js";
import { mediaFor } from "./real-temple-photos.js";
import { ALL_REAL_TEMPLES } from "./more-temples.js";
import { isDeepStrictEqual } from "node:util";
import {
  BODY_TRANSLATIONS,
  REVIEWED_LOCALES,
  TEMPLE_TRANSLATIONS,
  type TranslatedLocale,
} from "./temple-translations/index.js";

/**
 * Publishes the real temples (the founder-verified 15, then the team-researched batch in more-temples.ts)
 * through the normal workflow (create → draft → submit → approve),
 * so validation (provenance on every section, booking-mode link rules), audit and the public projection apply
 * exactly as for any temple. Idempotent: temples whose slug exists keep their content (edit them in the console),
 * except that a published temple with no photo gets one reviewed revision adding its Commons photo, and one
 * with a language missing gets a reviewed revision adding the machine translation, marked MACHINE (ADR-053).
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
      const added = await addMissingTranslations(content, existing.id, actor, t.slug);
      if (added.length) created.push(`${t.slug} (${added.join(", ")})`);
      continue;
    }
    const temple = await tenancy.createTemple(actor, {
      slug: t.slug,
      name: t.name,
      bookingMode: t.bookingMode,
    });
    const base = t.content as { texts: Record<string, unknown> };
    const { texts, translationStatus } = withTranslations(t.slug, base.texts, {});
    await content.saveDraft(temple.id, actor, {
      ...t.content,
      texts,
      translationStatus,
      media: mediaFor(t.slug),
    } as Record<string, unknown>);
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

/**
 * Adds the translations a temple lacks (ADR-053). A language already there is never replaced, except that
 * place names and timing labels are added to a text that is still exactly the first machine translation.
 * Languages in REVIEWED_LOCALES are published as REVIEWED, and an unchanged MACHINE text of theirs is
 * marked REVIEWED; text someone has edited is left for the console.
 */
function withTranslations(
  slug: string,
  texts: Record<string, unknown>,
  status: Record<string, unknown>,
): { texts: Record<string, unknown>; translationStatus: Record<string, unknown>; added: TranslatedLocale[] } {
  const out = { ...texts };
  const outStatus = { ...status };
  const added: TranslatedLocale[] = [];
  for (const locale of Object.keys(TEMPLE_TRANSLATIONS) as TranslatedLocale[]) {
    const full = TEMPLE_TRANSLATIONS[locale][slug];
    if (!full) continue;
    const checked = REVIEWED_LOCALES.includes(locale) ? "REVIEWED" : "MACHINE";
    const current = out[locale] as Record<string, unknown> | undefined;
    if (
      current &&
      outStatus[locale] === "MACHINE" &&
      checked === "REVIEWED" &&
      isDeepStrictEqual(current, full)
    ) {
      // Native speakers checked exactly this text: mark it reviewed. Edited text is left for the console.
      outStatus[locale] = "REVIEWED";
      added.push(locale);
      continue;
    }
    const untouched =
      current && !current.place && isDeepStrictEqual(current, BODY_TRANSLATIONS[locale][slug]);
    if (current && !untouched) continue;
    out[locale] = full;
    outStatus[locale] = checked;
    added.push(locale);
  }
  return { texts: out, translationStatus: outStatus, added };
}

/** One reviewed revision adding missing languages, when the temple is published and nobody is editing it. */
async function addMissingTranslations(
  content: ContentService,
  templeId: string,
  actor: Principal,
  slug: string,
): Promise<TranslatedLocale[]> {
  const state = await content.getState(templeId);
  const doc = state.published?.document as
    { texts: Record<string, unknown>; translationStatus?: Record<string, unknown> } | undefined;
  if (!doc || state.working) return [];
  const { texts, translationStatus, added } = withTranslations(slug, doc.texts, doc.translationStatus ?? {});
  if (!added.length) return [];
  await content.saveDraft(templeId, actor, { ...doc, texts, translationStatus } as Record<string, unknown>);
  const submitted = await content.submit(templeId, actor);
  await content.review(submitted.working!.id, actor, {
    decision: "approve",
    comment: `Translations updated (${added.join(", ")}): texts, place names and timing labels; Hindi, Tamil and Telugu checked by native speakers (founder, 15 Dec 2026)`,
  });
  return added;
}
