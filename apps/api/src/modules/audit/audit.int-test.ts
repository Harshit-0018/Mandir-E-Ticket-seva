import { AuditPage } from "@mds/contracts";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTempleWithAdmin,
  DATABASE_URL,
  type Harness,
  ORIGIN,
  signInPlatformAdmin,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";

describe("audit log", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  });
  afterAll(() => h.close());

  it("records temple actions with actor and before/after, newest first, with cursor paging", async () => {
    const platform = await signInPlatformAdmin(h);
    const { templeId, admin, adminEmail } = await createTempleWithAdmin(h, platform);
    for (let i = 0; i < 3; i++) {
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email: uniqueEmail("p"), role: "viewer" })
        .expect(204);
    }
    const first = AuditPage.parse(
      (await admin.get(`/v1/temples/${templeId}/audit?limit=2`).expect(200)).body,
    );
    expect(first.items).toHaveLength(2);
    expect(first.items[0]!.action).toBe("membership.invited");
    expect(first.items[0]!.actorEmail).toBe(adminEmail);
    expect(first.nextCursor).not.toBeNull();

    const all: string[] = [];
    let cursor: string | null = null;
    do {
      const url: string = `/v1/temples/${templeId}/audit?limit=2${cursor ? `&cursor=${cursor}` : ""}`;
      const page = AuditPage.parse((await admin.get(url).expect(200)).body);
      all.push(...page.items.map((i) => i.action));
      cursor = page.nextCursor;
    } while (cursor);
    expect(all.reverse()).toEqual([
      "temple.created",
      "membership.invited",
      "membership.created",
      "membership.invited",
      "membership.invited",
      "membership.invited",
    ]);

    const filtered = AuditPage.parse(
      (await admin.get(`/v1/temples/${templeId}/audit?action=temple.created`).expect(200)).body,
    );
    expect(filtered.items.map((i) => i.action)).toEqual(["temple.created"]);
    await admin.get(`/v1/temples/${templeId}/audit?cursor=not-a-cursor`).expect(400);
  });

  it("is append-only: UPDATE, DELETE and TRUNCATE are rejected by the database", async () => {
    const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => undefined });
    try {
      await expect(sql`update audit_log set action = 'tampered'`).rejects.toThrow(/append-only/);
      await expect(sql`delete from audit_log`).rejects.toThrow(/append-only/);
      await expect(sql`truncate audit_log`).rejects.toThrow(/append-only/);
    } finally {
      await sql.end();
    }
  });
});
