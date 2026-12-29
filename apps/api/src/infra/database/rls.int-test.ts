import { AccountExport, SavedAttendee, SavedAttendeeList } from "@mds/contracts";
import { sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTempleWithAdmin,
  type Harness,
  ORIGIN,
  signIn,
  signInPlatformAdmin,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";
import { verifyHostedDatabase } from "../../db/hosted.js";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { DRIZZLE, type Database } from "./database.module.js";
import { TenantScopeInterceptor } from "./tenant-scope.interceptor.js";

describe("row-level security (ADR-043) and saved family members", () => {
  let h: Harness;
  let db: Database;
  let scope: TenantScopeInterceptor;
  let platform: Awaited<ReturnType<typeof signInPlatformAdmin>>;

  beforeAll(async () => {
    h = await startHarness({ DB_POOL_MAX: "2", DB_TENANT_LOCK_MS: "500", DB_TENANT_STATEMENT_MS: "5000" });
    db = h.app.get(DRIZZLE);
    scope = h.app.get(TenantScopeInterceptor);
    platform = await signInPlatformAdmin(h);
  });
  afterAll(() => h.close());

  it("verifies a migrated cluster and serves concurrent cold requests with two connections", async () => {
    await verifyHostedDatabase(h.app.get<Env>(ENV));
    const ids = Array.from({ length: 6 }, () => crypto.randomUUID());
    const results = await Promise.all(
      ids.map((id) =>
        scope.run(id, async () => {
          const [row] =
            await db.execute(sql`select current_user as actor,current_setting('app.temple_id') as scope,
        current_setting('lock_timeout') as lock, current_setting('statement_timeout') as budget`);
          return row;
        }),
      ),
    );
    expect(results).toEqual(
      ids.map((id) => ({ actor: "mds_tenant", scope: id, lock: "500ms", budget: "5s" })),
    );
    const [outside] = await db.execute(
      sql`select current_user as actor,current_setting('lock_timeout') as lock`,
    );
    expect(outside?.actor).not.toBe("mds_tenant");
    expect(outside?.lock).not.toBe("500ms");
  });

  it("bounds lock waits and releases the transaction after a conflict", async () => {
    const key = crypto.randomUUID();
    const lock = sql`select pg_advisory_xact_lock(hashtext(${key}))`;
    const attempt = () =>
      scope.run(crypto.randomUUID(), async () => {
        await db.execute(lock);
      });
    await db.transaction(async (tx) => {
      await tx.execute(lock);
      await expect(attempt()).rejects.toMatchObject({ cause: { code: "55P03" } });
    });
    await expect(attempt()).resolves.toBeUndefined();
  });
  it("confines a temple-scoped transaction to its temple, even when the query forgets the filter", async () => {
    const a = await createTempleWithAdmin(h, platform);
    const b = await createTempleWithAdmin(h, platform);
    for (const t of [a, b]) {
      await t.admin
        .post(`/v1/temples/${t.templeId}/announcements`)
        .set("origin", ORIGIN)
        .send({ title: "Gate note", body: "For staff of this temple only" })
        .expect(201);
    }
    expect(await scope.active()).toBe(true);

    const seen = await scope.run(a.templeId, async () => {
      const who = await db.execute<{ u: string }>(sql`select current_user as u`);
      const rows = await db.execute<{ temple_id: string }>(sql`select temple_id from announcements`);
      return { user: who[0]!.u, temples: [...new Set(rows.map((r) => r.temple_id))] };
    });
    expect(seen.user).toBe("mds_tenant");
    expect(seen.temples).toEqual([a.templeId]);

    // Writing another temple's row is refused by the database.
    const refused = await scope
      .run(a.templeId, () =>
        db.execute(
          sql`insert into announcements (temple_id, title, body, starts_at) values (${b.templeId}, 'x', 'y', now())`,
        ),
      )
      .then(
        () => null,
        (e: { cause?: { message?: string } }) => e.cause?.message ?? String(e),
      );
    expect(refused).toMatch(/row-level security/);
    // Updating it silently matches nothing.
    const updated = await scope.run(a.templeId, () =>
      db.execute(
        sql`update announcements set title = 'changed' where temple_id = ${b.templeId} returning id`,
      ),
    );
    expect(updated).toHaveLength(0);

    // Outside a temple scope (public pages, workers) nothing changes.
    const all = await db.execute<{ n: number }>(
      sql`select count(distinct temple_id)::int as n from announcements where temple_id in (${a.templeId}, ${b.templeId})`,
    );
    expect(all[0]!.n).toBe(2);
  });

  it("serves temple workspace requests through the scoped transaction", async () => {
    const a = await createTempleWithAdmin(h, platform);
    const b = await createTempleWithAdmin(h, platform);
    await b.admin
      .post(`/v1/temples/${b.templeId}/announcements`)
      .set("origin", ORIGIN)
      .send({ title: "Only for temple B", body: "This note belongs to temple B." })
      .expect(201);
    const list = await a.admin.get(`/v1/temples/${a.templeId}/announcements`).expect(200);
    expect(JSON.stringify(list.body)).not.toContain("Only B");
    // Another temple's workspace stays closed by the guard (403), before any query runs.
    await a.admin.get(`/v1/temples/${b.templeId}/announcements`).expect(403);
  });

  it("saves family members for quick booking: own only, no duplicates, limit, export and deletion", async () => {
    const email = uniqueEmail("family");
    const me = await signIn(h, email);
    const other = await signIn(h, uniqueEmail("other"));
    const add = (agent: typeof me, displayName: string, ageBand = "ADULT") =>
      agent.post("/v1/me/attendees").set("origin", ORIGIN).send({ displayName, ageBand });

    const amma = SavedAttendee.parse((await add(me, "Amma", "SENIOR").expect(201)).body);
    await add(me, "Ravi").expect(201);
    await add(me, "  amma ").expect(409); // same name, any case or spacing
    await add(me, "", "ADULT").expect(400);
    await add(me, "Chotu", "TODDLER").expect(400);

    const list = SavedAttendeeList.parse((await me.get("/v1/me/attendees").expect(200)).body);
    expect(list.items.map((p) => p.displayName)).toEqual(["Amma", "Ravi"]);
    expect(list.max).toBe(12);

    const changed = await me
      .put(`/v1/me/attendees/${amma.id}`)
      .set("origin", ORIGIN)
      .send({ displayName: "Amma ji", ageBand: "SENIOR" })
      .expect(200);
    expect(changed.body.displayName).toBe("Amma ji");

    // Someone else cannot see, change or remove them.
    expect((await other.get("/v1/me/attendees").expect(200)).body.items).toEqual([]);
    await other
      .put(`/v1/me/attendees/${amma.id}`)
      .set("origin", ORIGIN)
      .send({ displayName: "X", ageBand: "ADULT" })
      .expect(404);
    await other.delete(`/v1/me/attendees/${amma.id}`).set("origin", ORIGIN).expect(404);
    await request(h.app.getHttpServer()).get("/v1/me/attendees").expect(401);

    // At most 12.
    for (let i = 3; i <= 12; i++) await add(me, `Person ${i}`).expect(201);
    await add(me, "Person 13").expect(409);

    // Audit records the change, never the name.
    const audit = await db.execute<{ action: string; after: unknown }>(
      sql`select action, after from audit_log where entity = 'saved_attendee' and entity_id = ${amma.id} order by at`,
    );
    expect(audit.map((r) => r.action)).toEqual(["user.attendee_saved", "user.attendee_updated"]);
    expect(JSON.stringify(audit)).not.toContain("Amma");

    // Export lists them; account deletion erases them.
    const exported = AccountExport.parse((await me.get("/v1/me/export").expect(200)).body);
    expect(exported.savedAttendees.map((p) => p.displayName)).toContain("Amma ji");
    await me.delete(`/v1/me/attendees/${amma.id}`).set("origin", ORIGIN).expect(204);
    await me.delete(`/v1/me/attendees/${amma.id}`).set("origin", ORIGIN).expect(404);
    await me.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
    const left = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from saved_attendees s join users u on u.id = s.user_id where u.email = ${email}`,
    );
    expect(left[0]!.n).toBe(0);
  });
});
