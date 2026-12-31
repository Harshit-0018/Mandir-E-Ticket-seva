import { randomUUID } from "node:crypto";
import { SystemStatus } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { grantDemoAccess } from "../../cli/demo-access.js";
import { seedDemoTemples } from "../../cli/seed-demo.js";
import { DRIZZLE, type Database } from "../../infra/database/database.module.js";
import { safeToPause } from "./application/review-idle.js";
import { sql as query } from "drizzle-orm";
import { Monitoring } from "../../infra/monitoring/monitoring.module.js";
import {
  createTempleWithAdmin,
  DATABASE_URL,
  type Harness,
  signIn,
  signInPlatformAdmin,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";
import { RetentionSweeper, UserLifecycleService } from "../identity/index.js";

describe("M8 operations: status page, retention, security headers, demo access", () => {
  let h: Harness;
  let sql: postgres.Sql;
  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 2 });
  });
  it("checks the deployed schema and refuses idle with pending delivery or a temple emergency", async () => {
    const db = h.app.get<Database>(DRIZZLE);
    await db.transaction(async (tx) => {
      expect(typeof (await safeToPause(tx))).toBe("boolean");
      // Empty session-local copies keep this test independent of other suites' fixtures.
      for (const table of [
        "temple_authorisations",
        "temples",
        "temple_emergencies",
        "booking_holds",
        "waitlist_entries",
        "bookings",
        "slots",
        "demo_queue",
        "crowd_watches",
        "outbox",
      ]) {
        await tx.execute(
          query.raw(
            `create temporary table ${table} on commit drop as select * from public.${table} with no data`,
          ),
        );
      }
      expect(await safeToPause(tx)).toBe(true);
      await tx.execute(query`insert into outbox(dispatched_at,failed_at) values(null,null)`);
      expect(await safeToPause(tx)).toBe(false);
      await tx.execute(query`update outbox set dispatched_at=now()`);
      expect(await safeToPause(tx)).toBe(true);
      await tx.execute(query`insert into temple_emergencies(ended_at) values(null)`);
      expect(await safeToPause(tx)).toBe(false);
      await tx.execute(query`update temple_emergencies set ended_at=now()`);
      await tx.execute(query`insert into booking_holds(status) values('ACTIVE')`);
      expect(await safeToPause(tx)).toBe(false);
      await tx.execute(query`update booking_holds set status='RELEASED'`);
      expect(await safeToPause(tx)).toBe(true);
      await tx.execute(query`insert into temple_authorisations(revoked_at) values(null)`);
      expect(await safeToPause(tx)).toBe(false);
    });
  });
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  it("sends defensive security headers on every API response", async () => {
    const res = await request(h.app.getHttpServer()).get("/v1/health/live").expect(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("shows platform staff the system status, and nobody else", async () => {
    const platform = await signInPlatformAdmin(h);
    const before = SystemStatus.parse((await platform.agent.get("/v1/admin/system").expect(200)).body);
    expect(before.checks.database.ok).toBe(true);
    expect(before.checks.cache.ok).toBe(true);
    expect(before.checks.postgis.detail).toMatch(/^PostGIS \d/);
    expect(before.jobs.map((j) => j.name)).toEqual([
      "outbox",
      "schedule",
      "holds",
      "crowd",
      "retention",
      "forecast",
    ]);

    // A job reports a heartbeat after a successful run; server errors are counted.
    await h.app.get(RetentionSweeper).runOnce();
    await h.app.get(Monitoring).serverError();
    const after = SystemStatus.parse((await platform.agent.get("/v1/admin/system").expect(200)).body);
    expect(after.jobs.find((j) => j.name === "retention")).toMatchObject({ status: "OK" });
    expect(after.serverErrorsLast24h).toBeGreaterThanOrEqual((before.serverErrorsLast24h ?? 0) + 1);
    expect(JSON.stringify(after)).not.toMatch(/@/); // no email addresses

    const { admin } = await createTempleWithAdmin(h, platform);
    await admin.get("/v1/admin/system").expect(403);
    await (await signIn(h, uniqueEmail("devotee"))).get("/v1/admin/system").expect(403);
    await request(h.app.getHttpServer()).get("/v1/admin/system").expect(401);
  });

  it("lists failed messages by kind with personal data masked, and platform admins can send them again", async () => {
    const platform = await signInPlatformAdmin(h);
    const type = `test.failed_${randomUUID().slice(0, 8)}`;
    for (const at of ["1 hour", "2 hours"])
      await sql`insert into outbox (event_type, aggregate_type, aggregate_id, payload, attempts, failed_at, last_error)
                values (${type}, 'test', ${randomUUID()}, '{}', 10, now() - ${at}::interval,
                        'Brevo 400: invalid recipient asha.devi@example.com')`;
    const status = SystemStatus.parse((await platform.agent.get("/v1/admin/system").expect(200)).body);
    const failure = status.outbox.failures.find((f) => f.eventType === type);
    expect(failure).toMatchObject({ count: 2, lastError: "Brevo 400: invalid recipient [email]" });
    expect(status.outbox.failed).toBeGreaterThanOrEqual(2);

    const { admin } = await createTempleWithAdmin(h, platform);
    await admin.post("/v1/admin/system/outbox/retry").send({ eventType: type }).expect(403);
    const res = await platform.agent
      .post("/v1/admin/system/outbox/retry")
      .send({ eventType: type })
      .expect(200);
    expect(res.body).toEqual({ requeued: 2 });
    const rows = await sql`select attempts, failed_at from outbox where event_type = ${type}`;
    expect(rows.every((r) => r.failed_at === null && r.attempts === 0)).toBe(true);
    const audit =
      await sql`select after from audit_log where action = 'platform.outbox_retried' order by at desc limit 1`;
    expect(audit[0]?.after).toMatchObject({ eventType: type, requeued: 2 });
    await sql`delete from outbox where event_type = ${type}`;
  });

  it("removes expired sessions, sign-in codes and old attempt counters, and keeps live ones", async () => {
    const email = uniqueEmail("ret");
    const agent = await signIn(h, email);
    const [{ id: userId }] = (await sql`select id from users where email = ${email}`) as unknown as [
      { id: string },
    ];
    const oldSession = randomUUID();
    await sql`insert into sessions (id, user_id, token, expires_at, created_at, updated_at, ip_address)
              values (${oldSession}, ${userId}, ${`tok-${oldSession}`}, now() - interval '1 day', now() - interval '8 days', now(), '203.0.113.9')`;
    await sql`insert into verifications (id, identifier, value, expires_at, created_at, updated_at)
              values (${randomUUID()}, ${`sign-in-otp-${email}`}, 'x', now() - interval '1 hour', now(), now())`;
    await sql`insert into rate_limits (id, key, count, last_request)
              values (gen_random_uuid(), ${`old-${userId}`}, 3, ${Date.now() - 2 * 86_400_000})`;

    const removed = await h.app.get(UserLifecycleService).purgeExpired(new Date());
    expect(removed.sessions).toBeGreaterThanOrEqual(1);
    expect(removed.codes).toBeGreaterThanOrEqual(1);
    expect(removed.counters).toBeGreaterThanOrEqual(1);
    expect(await sql`select 1 from sessions where id = ${oldSession}`).toHaveLength(0);
    // The live session still works.
    await agent.get("/v1/me").expect(200);
  });

  it("gives an email temple-admin access to demo temples only, idempotently", async () => {
    const platform = await signInPlatformAdmin(h);
    const email = uniqueEmail("founder");
    const actor = {
      userId: (await sql`select user_id from platform_roles limit 1`)[0]!.user_id as string,
      email: "seed@test.example",
      name: "Seed",
      platformRoles: ["platform_admin" as const],
    };
    await seedDemoTemples(h.app, actor);
    const real = await createTempleWithAdmin(h, platform);
    const granted = await grantDemoAccess(DATABASE_URL, email);
    expect(granted).toEqual(
      expect.arrayContaining(["demo-ganesh-mandir-pune", "demo-shiva-temple-varanasi"]),
    );
    expect(await grantDemoAccess(DATABASE_URL, email)).toEqual([]);

    const founder = await signIn(h, email);
    const me = (await founder.get("/v1/me").expect(200)).body as {
      memberships: { bookingMode: string; role: string }[];
    };
    expect(me.memberships.length).toBeGreaterThanOrEqual(3);
    expect(me.memberships.every((m) => m.bookingMode === "DEMO" && m.role === "temple_admin")).toBe(true);
    await founder.get(`/v1/temples/${real.templeId}/bookings?date=2026-12-07`).expect(403);
  });
});

describe("API rate limit (anti-automation)", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness({ API_RATE_LIMIT: "true", API_READS_PER_MINUTE: "5", API_WRITES_PER_MINUTE: "2" });
  });
  afterAll(async () => {
    Object.assign(process.env, {
      API_RATE_LIMIT: "false",
      API_READS_PER_MINUTE: "1200",
      API_WRITES_PER_MINUTE: "240",
    });
    await h.close();
  });

  it("answers 429 with Retry-After once a client exceeds the per-minute limit; health checks are exempt", async () => {
    const api = request(h.app.getHttpServer());
    // Spread over a fresh window to keep the test independent of earlier counts.
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++) statuses.push((await api.get("/v1/catalog/facets")).status);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(3);
    const limited = await api.get("/v1/catalog/facets");
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("RATE_LIMITED");
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    expect(limited.headers["ratelimit-limit"]).toBe("5");
    for (let i = 0; i < 10; i++) await api.get("/v1/health/live").expect(200);
  });
});
