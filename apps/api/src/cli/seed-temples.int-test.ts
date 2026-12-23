import { TempleContentDocument, TempleList, PublicTempleProfile } from "@mds/contracts";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  signInPlatformAdmin,
  ORIGIN,
  flushDirectoryEvents,
  DATABASE_URL,
  type Harness,
  startHarness,
  uniqueEmail,
} from "../test-support/harness.js";
import { bootstrapPlatformAdmin } from "./bootstrap-admin.js";
import { ALL_REAL_TEMPLES, MORE_TEMPLES } from "./more-temples.js";
import { DIRECTORY_TEMPLES } from "./directory.js";
import { REAL_TEMPLES } from "./real-temples.js";
import { seedDemoTemples } from "./seed-demo.js";
import { TEMPLE_TRANSLATIONS } from "./temple-translations/index.js";
import { seedRealTemples } from "./seed-temples.js";
import { ContentService } from "../modules/catalog/index.js";

describe("verified real temples seed", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  });
  afterAll(() => h.close());

  it("publishes every real temple through the workflow with sources on every section, idempotently", async () => {
    expect(ALL_REAL_TEMPLES).toHaveLength(100);
    expect(DIRECTORY_TEMPLES).toHaveLength(67);
    expect(REAL_TEMPLES).toHaveLength(15);
    expect(MORE_TEMPLES).toHaveLength(18);
    expect(new Set(ALL_REAL_TEMPLES.map((t) => t.slug)).size).toBe(ALL_REAL_TEMPLES.length);
    const email = uniqueEmail("content");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    const actor = { userId, email, name: "Content", platformRoles: ["platform_admin" as const] };
    // Other suites may have run first; only check that every verified temple ends up published once.
    await seedRealTemples(h.app, actor);
    await flushDirectoryEvents(h);
    expect(await seedRealTemples(h.app, actor)).toEqual([]);

    const api = request(h.app.getHttpServer());
    const platform = await signInPlatformAdmin(h);
    const all = TempleList.parse((await platform.agent.get("/v1/admin/temples").expect(200)).body).items;
    const ids = new Map(all.map((x) => [x.slug, x.id]));
    const content = h.app.get(ContentService);
    for (const t of ALL_REAL_TEMPLES) {
      const founderVerified = REAL_TEMPLES.includes(t);
      const id = ids.get(t.slug)!;
      const hidden = DIRECTORY_TEMPLES.includes(t);
      const res = await api.get("/v1/catalog/temples/" + t.slug).expect(hidden ? 404 : 200);
      const profile = hidden
        ? {
            bookingMode: all.find((x) => x.id === id)!.bookingMode,
            content: TempleContentDocument.parse((await content.getState(id)).published!.document),
          }
        : PublicTempleProfile.parse(res.body);
      expect(profile.bookingMode).toBe(t.bookingMode);
      expect(["INFO_ONLY", "EXTERNAL_OFFICIAL"]).toContain(profile.bookingMode);
      // Link-out only: booking URL present exactly for EXTERNAL_OFFICIAL temples.
      expect(Boolean(profile.content.links.officialBookingUrl)).toBe(t.bookingMode === "EXTERNAL_OFFICIAL");

      // No schedules or bookings on this platform for real temples.
      await api.get(`/v1/catalog/temples/${t.slug}/darshan-types`).expect(404);
      expect(profile.content.visitorGuide?.rail).toBeTruthy();
      expect(profile.content.visitorGuide?.airport).toBeTruthy();
      const noPhoto = ["shrinathji-temple-nathdwara", "sheetla-mata-temple-gurugram"].includes(t.slug);
      expect(profile.content.media).toHaveLength(noPhoto ? 0 : 1);
      if (DIRECTORY_TEMPLES.includes(t)) {
        expect(profile.bookingMode).toBe("INFO_ONLY");
        expect(profile.content.translationStatus).toEqual({ hi: "MACHINE", ta: "MACHINE", te: "MACHINE" });
        expect(
          profile.content.sources.filter((s) => s.url?.startsWith("https://")).length,
        ).toBeGreaterThanOrEqual(3);
      } else {
        expect(profile.content.sources.some((s) => s.type === "OFFICIAL_SITE")).toBe(true);
        expect(profile.content.sources.some((s) => s.key === "directory-guide" && s.url)).toBe(true);
        // The team-researched batch must say on the page that nobody has verified it yet.
        const check = profile.content.sources.find((s) => s.key === "check");
        expect(check?.title.includes("not yet verified")).toBe(!founderVerified);
      }
      if (noPhoto) {
        expect(profile.content.media).toHaveLength(0);
        continue;
      }
      const [photo] = profile.content.media;
      expect(profile.content.media).toHaveLength(1);
      expect(photo!.primary).toBe(true);
      expect(new URL(photo!.url).host).toBe("upload.wikimedia.org");
      expect(photo!.sourcePageUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(photo!.credit.length).toBeGreaterThan(0);
    }

    // Real temples are listed for search engines (unlike demo temples) and found by search.
    const sitemap = await api.get("/v1/catalog/sitemap").expect(200);
    const slugs = (sitemap.body as { items: { slug: string }[] }).items.map((i) => i.slug);
    for (const t of ALL_REAL_TEMPLES) expect(slugs.includes(t.slug)).toBe(!DIRECTORY_TEMPLES.includes(t));
    const sample = DIRECTORY_TEMPLES[0]!.slug,
      id = ids.get(sample)!;
    const path = "/v1/admin/temples/" + id + "/visibility";
    const before = (await content.getState(id)).published!.id;
    await api.patch(path).set("origin", ORIGIN).send({ directoryVisible: true }).expect(401);
    const change = (directoryVisible: boolean) =>
      platform.agent.patch(path).set("origin", ORIGIN).send({ directoryVisible }).expect(200);
    try {
      await change(true);
      await seedRealTemples(h.app, actor);
      await api.get("/v1/catalog/temples/" + sample).expect(200);
    } finally {
      await change(false);
    }
    await api.get("/v1/catalog/temples/" + sample).expect(404);
    expect((await content.getState(id)).published!.id).toBe(before);
    const search = await api.get("/v1/catalog/temples?q=kashi").expect(200);
    expect((search.body as { items: { slug: string }[] }).items.map((i) => i.slug)).toContain(
      "kashi-vishwanath-temple-varanasi",
    );
  });

  it("adds the photo to an already published temple that has none, through a reviewed revision", async () => {
    const email = uniqueEmail("content3");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    const actor = { userId, email, name: "Content", platformRoles: ["platform_admin" as const] };
    await seedRealTemples(h.app, actor);
    const api = request(h.app.getHttpServer());
    const slug = "kashi-vishwanath-temple-varanasi";
    const before = PublicTempleProfile.parse((await api.get(`/v1/catalog/temples/${slug}`).expect(200)).body);
    // Simulate a temple published before photos existed: publish a revision without media.
    const content = h.app.get(ContentService);
    const state = await content.getState(before.id);
    await content.saveDraft(before.id, actor, { ...(state.published!.document as object), media: [] });
    const submitted = await content.submit(before.id, actor);
    await content.review(submitted.working!.id, actor, { decision: "approve" });
    const bare = PublicTempleProfile.parse((await api.get(`/v1/catalog/temples/${slug}`).expect(200)).body);
    expect(bare.content.media).toHaveLength(0);

    expect(await seedRealTemples(h.app, actor)).toEqual([`${slug} (photo)`]);
    const after = PublicTempleProfile.parse((await api.get(`/v1/catalog/temples/${slug}`).expect(200)).body);
    expect(after.content.media[0]?.credit).toBe("Architkumar1234");
    expect(after.content.texts.en?.about).toBe(before.content.texts.en?.about);
    // Running again changes nothing.
    expect(await seedRealTemples(h.app, actor)).toEqual([]);
  });

  it("adds machine translations marked for review, shows them per language and never overwrites people's text", async () => {
    const email = uniqueEmail("content4");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    const actor = { userId, email, name: "Content", platformRoles: ["platform_admin" as const] };
    await seedRealTemples(h.app, actor);
    const api = request(h.app.getHttpServer());
    const slug = "tirumala-venkateswara-temple";
    const get = async (locale: string) =>
      PublicTempleProfile.parse(
        (await api.get(`/v1/catalog/temples/${slug}?locale=${locale}`).expect(200)).body,
      );

    const hi = await get("hi");
    expect(hi.textsLocale).toBe("hi");
    expect(hi.textsMachineTranslated).toBe(false);
    expect(hi.content.texts.hi?.name).toBe("श्री वेंकटेश्वर स्वामी मंदिर, तिरुमला");
    expect(hi.content.translationStatus).toEqual({ hi: "REVIEWED", ta: "REVIEWED", te: "REVIEWED" });
    // Place names and timing note travel with the texts (no timing labels: Tirumala publishes none).
    expect(hi.content.texts.hi?.place).toEqual({
      addressLine: "तिरुमला पहाड़ियाँ",
      city: "तिरुमला",
      district: "तिरुपति",
    });
    expect(hi.content.texts.hi?.timingsNote).toMatch(/^दर्शन का समय रोज़ बदलता है/);
    const te = await get("te");
    expect(te.textsMachineTranslated).toBe(false);
    expect(te.content.texts.te?.name).toBe("శ్రీ వేంకటేశ్వర స్వామి ఆలయం, తిరుమల");
    const en = await get("en");
    expect(en.textsLocale).toBe("en");
    expect(en.textsMachineTranslated).toBe(false);
    // Searching in Tamil finds the temple by its Tamil name, and the card shows the Tamil town.
    const ta = await api.get(`/v1/catalog/temples?q=${encodeURIComponent("திருமலை")}&locale=ta`).expect(200);
    expect(ta.body.items[0]).toMatchObject({
      slug,
      name: "ஸ்ரீ வேங்கடேஸ்வர சுவாமி கோயில், திருமலை",
      city: "திருமலை",
      district: "திருப்பதி",
    });
    // Timing labels follow the order of the English timings.
    const kashiSlug = "kashi-vishwanath-temple-varanasi";
    const kashiHi = PublicTempleProfile.parse(
      (await api.get(`/v1/catalog/temples/${kashiSlug}?locale=hi`).expect(200)).body,
    );
    expect(kashiHi.content.texts.hi?.timingLabels).toHaveLength(kashiHi.content.timings.length);
    expect(kashiHi.content.texts.hi?.timingLabels?.[1]).toBe("सामान्य दर्शन");

    // A Hindi text checked and edited by a person is never replaced; a missing language is added back.
    const content = h.app.get(ContentService);
    const doc = (await content.getState(hi.id)).published!.document as Record<string, unknown> & {
      texts: Record<string, unknown>;
    };
    const reviewedHi = { ...(doc.texts.hi as object), name: "श्री वेंकटेश्वर स्वामी मंदिर (जाँचा गया)" };
    await content.saveDraft(hi.id, actor, {
      ...doc,
      texts: { en: doc.texts.en, hi: reviewedHi },
      translationStatus: { hi: "REVIEWED" },
    });
    const submitted = await content.submit(hi.id, actor);
    await content.review(submitted.working!.id, actor, { decision: "approve" });

    expect(await seedRealTemples(h.app, actor)).toEqual([`${slug} (ta, te)`]);
    const after = await get("hi");
    expect(after.content.texts.hi?.name).toBe("श्री वेंकटेश्वर स्वामी मंदिर (जाँचा गया)");
    expect(after.textsMachineTranslated).toBe(false);
    expect(after.content.translationStatus).toEqual({ hi: "REVIEWED", ta: "REVIEWED", te: "REVIEWED" });
    expect(await seedRealTemples(h.app, actor)).toEqual([]);

    // A temple published with the first translations (body only, Tamil checked): place names and timing
    // labels are added where the body is unchanged, and that language goes back to MACHINE because the
    // new labels are unchecked; a translation someone has since edited is left alone.
    const k = PublicTempleProfile.parse((await api.get(`/v1/catalog/temples/${kashiSlug}`).expect(200)).body);
    const kDoc = (await content.getState(k.id)).published!.document as Record<string, unknown> & {
      texts: Record<string, Record<string, unknown>>;
    };
    const bodyOnly = (t: Record<string, unknown>) => {
      const { place: _p, timingLabels: _l, timingsNote: _n, ...rest } = t;
      return rest;
    };
    await content.saveDraft(k.id, actor, {
      ...kDoc,
      texts: {
        en: kDoc.texts.en,
        hi: bodyOnly(kDoc.texts.hi!),
        ta: bodyOnly(kDoc.texts.ta!),
        te: { ...bodyOnly(kDoc.texts.te!), visitingTips: "మార్చిన వచనం" },
      },
      translationStatus: { hi: "MACHINE", ta: "REVIEWED", te: "MACHINE" },
    });
    const sub2 = await content.submit(k.id, actor);
    await content.review(sub2.working!.id, actor, { decision: "approve" });
    expect(await seedRealTemples(h.app, actor)).toEqual([`${kashiSlug} (hi, ta)`]);
    const k2 = PublicTempleProfile.parse(
      (await api.get(`/v1/catalog/temples/${kashiSlug}`).expect(200)).body,
    );
    expect(k2.content.translationStatus).toEqual({ hi: "REVIEWED", ta: "REVIEWED", te: "MACHINE" });
    expect(k2.content.texts.ta?.place?.city).toBe("வாரணாசி");
    expect(k2.content.texts.te?.place).toBeUndefined();
    expect(k2.content.texts.te?.visitingTips).toBe("మార్చిన వచనం");
    expect(await seedRealTemples(h.app, actor)).toEqual([]);

    // An unchanged machine translation in a checked language is marked reviewed.
    const kDoc2 = (await content.getState(k.id)).published!.document as Record<string, unknown> & {
      texts: Record<string, unknown>;
    };
    await content.saveDraft(k.id, actor, {
      ...kDoc2,
      texts: { ...kDoc2.texts, te: TEMPLE_TRANSLATIONS.te[kashiSlug] },
      translationStatus: { hi: "REVIEWED", ta: "REVIEWED", te: "MACHINE" },
    });
    const sub3 = await content.submit(k.id, actor);
    await content.review(sub3.working!.id, actor, { decision: "approve" });
    expect(await seedRealTemples(h.app, actor)).toEqual([`${kashiSlug} (te)`]);
    const k3 = PublicTempleProfile.parse(
      (await api.get(`/v1/catalog/temples/${kashiSlug}`).expect(200)).body,
    );
    expect(k3.content.translationStatus).toEqual({ hi: "REVIEWED", ta: "REVIEWED", te: "REVIEWED" });
    expect(await seedRealTemples(h.app, actor)).toEqual([]);
    // Restore the reviewed Tirumala fixture for repeated local runs.
    await content.saveDraft(hi.id, actor, doc);
    const restored = await content.submit(hi.id, actor);
    await content.review(restored.working!.id, actor, { decision: "approve" });
  });

  it("keeps fictional demo temples apart from real ones in nearby lists and browsing order", async () => {
    const email = uniqueEmail("content2");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    const actor = { userId, email, name: "Content", platformRoles: ["platform_admin" as const] };
    await seedRealTemples(h.app, actor);
    await seedDemoTemples(h.app, actor);
    const api = request(h.app.getHttpServer());
    const slugsOf = (r: request.Response) => r.body as { slug: string }[] | { items: { slug: string }[] };
    // Kashi Vishwanath and the demo Shiva temple share a city; neither lists the other.
    const realNearby = slugsOf(
      await api.get("/v1/catalog/temples/kashi-vishwanath-temple-varanasi/nearby").expect(200),
    );
    const demoNearby = slugsOf(
      await api.get("/v1/catalog/temples/demo-shiva-temple-varanasi/nearby").expect(200),
    );
    const list = (x: ReturnType<typeof slugsOf>) => (Array.isArray(x) ? x : x.items).map((i) => i.slug);
    expect(list(realNearby)).not.toContain("demo-shiva-temple-varanasi");
    expect(list(demoNearby)).not.toContain("kashi-vishwanath-temple-varanasi");
    // Browsing without a search lists every real temple before any demo temple.
    const modes: boolean[] = [];
    const seen = new Set<string>();
    for (let page = 1; page <= 100; page++) {
      const { body } = await api.get("/v1/catalog/temples?pageSize=50&page=" + page).expect(200);
      for (const item of body.items) {
        expect(seen.has(item.slug)).toBe(false);
        seen.add(item.slug);
        modes.push(item.bookingMode === "DEMO");
      }
      if (modes.length >= body.total) break;
    }
    expect(seen.size).toBeGreaterThanOrEqual(36);
    for (const t of DIRECTORY_TEMPLES) expect(seen.has(t.slug)).toBe(false);
    expect(modes).toContain(true);
    expect(modes.indexOf(true)).toBeGreaterThan(modes.lastIndexOf(false));
  });
});
