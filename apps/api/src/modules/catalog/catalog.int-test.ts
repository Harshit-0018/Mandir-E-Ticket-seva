import { randomUUID } from "node:crypto";
import {
  ContentState,
  ProblemDetails,
  PublicTempleProfile,
  ReviewQueue,
  type TempleContentInput,
  TempleSearchResult,
} from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Agent,
  createTempleWithAdmin,
  DATABASE_URL,
  type Harness,
  invitationTokenFor,
  ORIGIN,
  signIn,
  signInPlatformAdmin,
  startHarness,
  uniqueEmail,
  uniqueSlug,
} from "../../test-support/harness.js";

const today = "2026-11-20";
const doc = (name: string, over: Partial<TempleContentInput> = {}): TempleContentInput => ({
  texts: { en: { name, shortDescription: `${name} short description.`, about: `About ${name}.` } },
  location: {
    lat: 12.97 + Math.random() / 100,
    lng: 77.59 + Math.random() / 100,
    addressLine: "1 Test Road",
    city: "Bengaluru",
    district: "Bengaluru Urban",
    stateCode: "KA",
    pincode: "560001",
  },
  deities: ["Hanuman"],
  gates: [
    { key: "main", name: "Main Gate", accessible: false },
    { key: "east", name: "East Gate", accessible: true },
  ],
  sources: [{ key: "visit", type: "FIELD_VISIT", title: "Field visit", capturedAt: today }],
  provenance: {
    about: { sourceKey: "visit", verifiedAt: today },
    location: { sourceKey: "visit", verifiedAt: today },
    gates: { sourceKey: "visit", verifiedAt: today },
  },
  ...over,
});

async function grantPlatformRole(email: string, role: string) {
  const sql = postgres(DATABASE_URL, { max: 1 });
  await sql`insert into platform_roles (user_id, role) select id, ${role} from users where email = ${email}`;
  await sql.end();
}

describe("catalog: content workflow and public catalogue", () => {
  let h: Harness;
  let platform: { email: string; agent: Agent };
  let reviewer: Agent;

  beforeAll(async () => {
    h = await startHarness();
    platform = await signInPlatformAdmin(h);
    const reviewerEmail = uniqueEmail("reviewer");
    reviewer = await signIn(h, reviewerEmail);
    await grantPlatformRole(reviewerEmail, "content_reviewer");
  });
  afterAll(() => h.close());

  const save = (agent: Agent, templeId: string, document: unknown) =>
    agent.put(`/v1/temples/${templeId}/content/draft`).set("origin", ORIGIN).send({ document });
  const submit = (agent: Agent, templeId: string) =>
    agent.post(`/v1/temples/${templeId}/content/submit`).set("origin", ORIGIN).send({});
  const decide = (agent: Agent, revisionId: string, body: object) =>
    agent.post(`/v1/admin/content/reviews/${revisionId}`).set("origin", ORIGIN).send(body);
  const publicSearch = (q: string) =>
    request(h.app.getHttpServer()).get(`/v1/catalog/temples?${q}`).expect(200);

  it("runs draft → incomplete submit → submit → reject → fix → approve → public", async () => {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const name = `Workflow Mandir ${randomUUID().slice(0, 6)}`;

    // Drafts may be incomplete.
    await save(admin, templeId, { texts: { en: { name } } }).expect(200);
    const incomplete = await submit(admin, templeId).expect(400);
    const problem = ProblemDetails.parse(incomplete.body);
    expect(problem.code).toBe("VALIDATION_FAILED");
    expect(problem.errors?.some((e) => e.path.startsWith("location"))).toBe(true);

    // Not public before publication; DRAFT temples are hidden.
    const before = TempleSearchResult.parse((await publicSearch(`q=${encodeURIComponent(name)}`)).body);
    expect(before.total).toBe(0);

    await save(admin, templeId, doc(name)).expect(200);
    const submitted = ContentState.parse((await submit(admin, templeId).expect(200)).body);
    expect(submitted.working?.status).toBe("IN_REVIEW");
    const revisionId = submitted.working!.id;

    // Locked while under review.
    expect((await save(admin, templeId, doc(name)).expect(409)).body.title).toBe("Under review");

    // Appears in the review queue.
    const queue = ReviewQueue.parse((await reviewer.get("/v1/admin/content/reviews").expect(200)).body);
    expect(queue.items.find((i) => i.revisionId === revisionId)?.isFirstPublication).toBe(true);

    // Rejection needs a reason; the editor sees it and can edit again.
    await decide(reviewer, revisionId, { decision: "reject" }).expect(400);
    const rejected = ContentState.parse(
      (
        await decide(reviewer, revisionId, {
          decision: "reject",
          comment: "Please add the darshan timings.",
        }).expect(200)
      ).body,
    );
    expect(rejected.working).toMatchObject({
      status: "REJECTED",
      reviewComment: "Please add the darshan timings.",
    });

    const fixed = doc(name, {
      timings: [{ days: [0, 1, 2, 3, 4, 5, 6], opens: "06:00", closes: "12:00", label: "Morning darshan" }],
    });
    fixed.provenance!.timings = { sourceKey: "visit", verifiedAt: today };
    await save(admin, templeId, fixed).expect(200);
    const resubmitted = ContentState.parse((await submit(admin, templeId).expect(200)).body);

    const published = ContentState.parse(
      (await decide(reviewer, resubmitted.working!.id, { decision: "approve" }).expect(200)).body,
    );
    expect(published.working).toBeNull();
    expect(published.published?.status).toBe("PUBLISHED");

    // Public now: search, profile, temple ACTIVE, revalidation queued, audit trail.
    const found = TempleSearchResult.parse((await publicSearch(`q=${encodeURIComponent(name)}`)).body);
    expect(found.items[0]).toMatchObject({ name, stateCode: "KA", bookingMode: "DEMO" });
    const slug = found.items[0]!.slug;
    const profile = PublicTempleProfile.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}`).expect(200)).body,
    );
    expect(profile.content.timings).toHaveLength(1);
    expect(profile.content.provenance.timings?.sourceKey).toBe("visit");

    const sql = postgres(DATABASE_URL, { max: 1 });
    const [temple] = await sql`select status from temples where id = ${templeId}`;
    const events =
      await sql`select event_type from outbox where temple_id = ${templeId} and event_type = 'catalog.temple_published'`;
    const audit =
      await sql`select action from audit_log where temple_id = ${templeId} and action like 'content.%' order by at`;
    await sql.end();
    expect(temple!.status).toBe("ACTIVE");
    expect(events).toHaveLength(1);
    expect(audit.map((a) => a.action)).toEqual([
      "content.draft_saved",
      "content.draft_saved",
      "content.submitted",
      "content.rejected",
      "content.draft_saved",
      "content.submitted",
      "content.published",
    ]);
  });

  it("rechecks visibility and revision on warm multilingual profile reads", async () => {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const name = "Cache Mandir " + randomUUID().slice(0, 6);
    const publish = async (title: string) => {
      await save(admin, templeId, doc(title)).expect(200);
      const state = ContentState.parse((await submit(admin, templeId).expect(200)).body);
      await decide(reviewer, state.working!.id, { decision: "approve" }).expect(200);
    };
    await publish(name);
    const slug = TempleSearchResult.parse((await publicSearch("q=" + encodeURIComponent(name))).body)
      .items[0]!.slug;
    const get = () => request(h.app.getHttpServer()).get("/v1/catalog/temples/" + slug + "?locale=hi");
    const readName = async () =>
      PublicTempleProfile.parse((await get().expect(200)).body).content.texts.en.name;
    expect(await readName()).toBe(name);
    expect(await readName()).toBe(name);
    await publish(name + " Updated");
    expect(await readName()).toBe(name + " Updated");
    const client = postgres(DATABASE_URL, { max: 1 });
    try {
      await client`update temples set directory_visible=false where id=${templeId}`;
      await get().expect(404);
    } finally {
      await client.end();
    }
  });

  it("keeps gate ids stable across publications and deactivates removed gates", async () => {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const name = `Gates Mandir ${randomUUID().slice(0, 6)}`;
    const publish = async (d: TempleContentInput) => {
      await save(admin, templeId, d).expect(200);
      const s = ContentState.parse((await submit(admin, templeId).expect(200)).body);
      await decide(reviewer, s.working!.id, { decision: "approve" }).expect(200);
    };
    const gates = async () => {
      const sql = postgres(DATABASE_URL, { max: 1 });
      const rows =
        await sql`select id, key, active, name from temple_gates where temple_id = ${templeId} order by key`;
      await sql.end();
      return rows;
    };
    await publish(doc(name));
    const first = await gates();
    await publish(doc(name, { gates: [{ key: "main", name: "Main Gate (renamed)", accessible: true }] }));
    const second = await gates();
    const main1 = first.find((g) => g.key === "main")!;
    const main2 = second.find((g) => g.key === "main")!;
    expect(main2.id).toBe(main1.id);
    expect(main2.name).toBe("Main Gate (renamed)");
    expect(second.find((g) => g.key === "east")!.active).toBe(false);

    // The earlier published revision is superseded, not deleted.
    const sql = postgres(DATABASE_URL, { max: 1 });
    const statuses =
      await sql`select status from content_revisions where temple_id = ${templeId} order by created_at`;
    await sql.end();
    expect(statuses.map((s) => s.status)).toEqual(["SUPERSEDED", "PUBLISHED"]);
  });

  it("enforces four-eyes review except for platform admins", async () => {
    const reviewerEmail = uniqueEmail("rev2");
    const reviewer2 = await signIn(h, reviewerEmail);
    await grantPlatformRole(reviewerEmail, "content_reviewer");
    const temple = await platform.agent
      .post("/v1/admin/temples")
      .set("origin", ORIGIN)
      .send({ slug: uniqueSlug(), name: "Info Temple", bookingMode: "INFO_ONLY" })
      .expect(201);
    const id = temple.body.id as string;

    // Reviewer drafts on behalf of a temple without staff, then cannot approve their own work.
    await reviewer2
      .put(`/v1/admin/temples/${id}/content/draft`)
      .set("origin", ORIGIN)
      .send({ document: doc("Info Temple") })
      .expect(200);
    const s = ContentState.parse(
      (
        await reviewer2
          .post(`/v1/admin/temples/${id}/content/submit`)
          .set("origin", ORIGIN)
          .send({})
          .expect(200)
      ).body,
    );
    await decide(reviewer2, s.working!.id, { decision: "approve" }).expect(403);
    await decide(reviewer, s.working!.id, { decision: "approve" }).expect(200);

    // A platform admin may self-approve; it is recorded.
    await platform.agent
      .put(`/v1/admin/temples/${id}/content/draft`)
      .set("origin", ORIGIN)
      .send({ document: doc("Info Temple v2") })
      .expect(200);
    const s2 = ContentState.parse(
      (
        await platform.agent
          .post(`/v1/admin/temples/${id}/content/submit`)
          .set("origin", ORIGIN)
          .send({})
          .expect(200)
      ).body,
    );
    await decide(platform.agent, s2.working!.id, { decision: "approve" }).expect(200);
    const sql = postgres(DATABASE_URL, { max: 1 });
    const [last] =
      await sql`select after from audit_log where temple_id = ${id} and action = 'content.published' order by at desc limit 1`;
    await sql.end();
    expect(last!.after).toMatchObject({ selfApproved: true });

    // Already-reviewed revisions cannot be reviewed again.
    await decide(reviewer, s2.working!.id, { decision: "reject", comment: "Too late now" }).expect(409);
  });

  it("requires an official booking link for EXTERNAL_OFFICIAL temples", async () => {
    const t = await platform.agent
      .post("/v1/admin/temples")
      .set("origin", ORIGIN)
      .send({ slug: uniqueSlug(), name: "Official Temple", bookingMode: "EXTERNAL_OFFICIAL" })
      .expect(201);
    const id = t.body.id as string;
    await platform.agent
      .put(`/v1/admin/temples/${id}/content/draft`)
      .set("origin", ORIGIN)
      .send({ document: doc("Official Temple") })
      .expect(200);
    const res = await platform.agent
      .post(`/v1/admin/temples/${id}/content/submit`)
      .set("origin", ORIGIN)
      .send({})
      .expect(400);
    expect(ProblemDetails.parse(res.body).errors?.[0]?.path).toBe("links.officialBookingUrl");
  });

  it("restricts content editing by role and tenant", async () => {
    const a = await createTempleWithAdmin(h, platform);
    const b = await createTempleWithAdmin(h, platform);
    await save(a.admin, b.templeId, doc("Intruder")).expect(403);
    await a.admin.get(`/v1/temples/${b.templeId}/content`).expect(403);

    const viewerEmail = uniqueEmail("viewer");
    await a.admin
      .post(`/v1/temples/${a.templeId}/invitations`)
      .set("origin", ORIGIN)
      .send({ email: viewerEmail, role: "viewer" })
      .expect(204);
    await h.dispatcher.runOnce();
    const viewer = await signIn(h, viewerEmail);
    await viewer
      .post("/v1/invitations/accept")
      .set("origin", ORIGIN)
      .send({ token: invitationTokenFor(h, viewerEmail) })
      .expect(200);
    await save(viewer, a.templeId, doc("Viewer edit")).expect(403);

    // Temple staff cannot reach the review queue or approve.
    await a.admin.get("/v1/admin/content/reviews").expect(403);
  });

  it("searches with typos, filters, geo distance and pagination; public without login", async () => {
    const tag = randomUUID().slice(0, 6);
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const name = `Sankatmochan Hanuman Mandir ${tag}`;
    const d = doc(name, {
      texts: {
        en: { name, shortDescription: name + " short description.", about: "About " + name + "." },
        hi: { name: "संकटमोचन मंदिर", shortDescription: "हनुमान जी का मंदिर", about: "लखनऊ में हनुमान जी का मंदिर।" },
      },
      location: {
        lat: 26.85,
        lng: 80.95,
        addressLine: "Road",
        city: "Lucknow",
        district: "Lucknow",
        stateCode: "UP",
        pincode: "226001",
      },
    });
    await save(admin, templeId, d).expect(200);
    const s = ContentState.parse((await submit(admin, templeId).expect(200)).body);
    await decide(reviewer, s.working!.id, { decision: "approve" }).expect(200);

    const typo = TempleSearchResult.parse(
      (await publicSearch(`q=${encodeURIComponent(`sankatmochn ${tag}`)}`)).body,
    );
    expect(typo.items.map((i) => i.name)).toContain(name);

    const filtered = TempleSearchResult.parse((await publicSearch(`state=UP&deity=hanuman&q=${tag}`)).body);
    expect(filtered.items.map((i) => i.name)).toEqual([name]);
    const localized = TempleSearchResult.parse((await publicSearch(`state=UP&locale=hi&q=${tag}`)).body);
    expect(localized.items[0]).toMatchObject({
      name: "संकटमोचन मंदिर",
      textsLocale: "hi",
      city: "Lucknow",
      image: null,
    });
    const fallback = TempleSearchResult.parse((await publicSearch(`state=UP&locale=te&q=${tag}`)).body);
    expect(fallback.items).toEqual(filtered.items);

    const near = TempleSearchResult.parse((await publicSearch("near=26.86,80.94&radiusKm=10")).body);
    const hit = near.items.find((i) => i.name === name);
    expect(hit?.distanceKm).toBeGreaterThan(0);
    expect(hit!.distanceKm!).toBeLessThan(3);

    const far = TempleSearchResult.parse((await publicSearch("near=8.5,77.0&radiusKm=5")).body);
    expect(far.items.map((i) => i.name)).not.toContain(name);

    // Pagination must work in isolation, even on a fresh database with no other tests run.
    const second = await createTempleWithAdmin(h, platform);
    await save(second.admin, second.templeId, doc("Pagination " + randomUUID())).expect(200);
    const draft = ContentState.parse((await submit(second.admin, second.templeId).expect(200)).body);
    await decide(reviewer, draft.working!.id, { decision: "approve" }).expect(200);
    const page = TempleSearchResult.parse((await publicSearch("pageSize=1&page=1")).body);
    expect(page.items).toHaveLength(1);
    expect(page.total).toBeGreaterThan(1);

    await request(h.app.getHttpServer()).get("/v1/catalog/temples?near=not-a-point").expect(400);
    const facets = await request(h.app.getHttpServer()).get("/v1/catalog/facets").expect(200);
    expect(facets.headers["cache-control"]).toContain("no-store");
  });
});
