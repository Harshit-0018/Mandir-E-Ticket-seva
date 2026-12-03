import { PublicTempleProfile } from "@mds/contracts";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL, type Harness, startHarness, uniqueEmail } from "../test-support/harness.js";
import { bootstrapPlatformAdmin } from "./bootstrap-admin.js";
import { REAL_TEMPLES } from "./real-temples.js";
import { seedRealTemples } from "./seed-temples.js";

describe("verified real temples seed", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  });
  afterAll(() => h.close());

  it("publishes all 15 through the workflow with sources on every section, idempotently", async () => {
    expect(REAL_TEMPLES).toHaveLength(15);
    const email = uniqueEmail("content");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    const actor = { userId, email, name: "Content", platformRoles: ["platform_admin" as const] };
    // Other suites may have run first; only check that every verified temple ends up published once.
    await seedRealTemples(h.app, actor);
    expect(await seedRealTemples(h.app, actor)).toEqual([]);

    const api = request(h.app.getHttpServer());
    for (const t of REAL_TEMPLES) {
      const profile = PublicTempleProfile.parse(
        (await api.get(`/v1/catalog/temples/${t.slug}`).expect(200)).body,
      );
      expect(profile.bookingMode).toBe(t.bookingMode);
      expect(["INFO_ONLY", "EXTERNAL_OFFICIAL"]).toContain(profile.bookingMode);
      // Link-out only: booking URL present exactly for EXTERNAL_OFFICIAL temples.
      expect(Boolean(profile.content.links.officialBookingUrl)).toBe(t.bookingMode === "EXTERNAL_OFFICIAL");
      expect(profile.content.sources.some((s) => s.type === "OFFICIAL_SITE")).toBe(true);
      // No schedules or bookings on this platform for real temples.
      await api.get(`/v1/catalog/temples/${t.slug}/darshan-types`).expect(404);
    }

    // Real temples are listed for search engines (unlike demo temples) and found by search.
    const sitemap = await api.get("/v1/catalog/sitemap").expect(200);
    const slugs = (sitemap.body as { items: { slug: string }[] }).items.map((i) => i.slug);
    for (const t of REAL_TEMPLES) expect(slugs).toContain(t.slug);
    const search = await api.get("/v1/catalog/temples?q=kashi").expect(200);
    expect((search.body as { items: { slug: string }[] }).items.map((i) => i.slug)).toContain(
      "kashi-vishwanath-temple-varanasi",
    );
  });
});
