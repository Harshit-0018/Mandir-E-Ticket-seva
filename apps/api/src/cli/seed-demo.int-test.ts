import { PublicTempleProfile } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL, type Harness, startHarness, uniqueEmail } from "../test-support/harness.js";
import { bootstrapPlatformAdmin } from "./bootstrap-admin.js";
import { DEMO_TEMPLES } from "./demo-content.js";
import { seedDemoSchedules, seedDemoTemples } from "./seed-demo.js";

describe("demo seed", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  });
  afterAll(() => h.close());

  it("publishes the fictional demo temples through the workflow, idempotently", async () => {
    const email = uniqueEmail("seed");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    const actor = { userId, email, name: "Seed", platformRoles: ["platform_admin" as const] };
    await seedDemoTemples(h.app, actor);
    expect(await seedDemoTemples(h.app, actor)).toEqual([]);

    for (const demo of DEMO_TEMPLES) {
      const res = await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${demo.slug}`).expect(200);
      const profile = PublicTempleProfile.parse(res.body);
      expect(profile.bookingMode).toBe("DEMO");
      expect(profile.content.texts.en.about).toContain("does not exist");
      expect(profile.content.sources[0]!.title).toMatch(/Fictional demonstration/);
    }
    // Fictional temples must never be offered to search engines.
    const sitemap = await request(h.app.getHttpServer()).get("/v1/catalog/sitemap").expect(200);
    const slugs = (sitemap.body as { items: { slug: string }[] }).items.map((i) => i.slug);
    for (const demo of DEMO_TEMPLES) expect(slugs).not.toContain(demo.slug);

    // Schedules: activated with slots, idempotent, visible through the public availability API.
    // (Another test file sharing the CI database may have seeded them already; then the first call adds nothing.)
    const schedules = await seedDemoSchedules(h.app, actor);
    if (schedules.length) expect(schedules).toContain("demo-ganesh-mandir-pune/general");
    expect(await seedDemoSchedules(h.app, actor)).toEqual([]);
    const types = await request(h.app.getHttpServer())
      .get("/v1/catalog/temples/demo-ganesh-mandir-pune/darshan-types")
      .expect(200);
    expect(types.body.items.map((t: { code: string }) => t.code)).toEqual(["general", "aarti", "special"]);
    const cal = await request(h.app.getHttpServer())
      .get(`/v1/catalog/temples/demo-ganesh-mandir-pune/darshan-types/${types.body.items[0].id}/calendar`)
      .expect(200);
    expect(cal.body.days).toHaveLength(30);
    expect(cal.body.days.filter((d: { state: string }) => d.state === "AVAILABLE").length).toBeGreaterThan(
      25,
    );

    const sql = postgres(DATABASE_URL, { max: 1 });
    const rows =
      await sql`select t.booking_mode from temples t where t.slug = any(${DEMO_TEMPLES.map((d) => d.slug)})`;
    await sql.end();
    expect(rows.every((r) => r.booking_mode === "DEMO")).toBe(true);
  });
});
