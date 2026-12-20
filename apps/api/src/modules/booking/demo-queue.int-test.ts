import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, it, expect, vi } from "vitest";
import postgres from "postgres";
import { DemoBoard, AccountExport } from "@mds/contracts";
import { Clock } from "../../common/clock.js";
import {
  type Agent,
  createTempleWithAdmin,
  DATABASE_URL,
  type Harness,
  ORIGIN,
  signIn,
  signInPlatformAdmin,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";
describe("demo virtual queue", () => {
  let h: Harness;
  let sql: postgres.Sql;
  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 2 });
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await sql.end();
    await h.close();
  });
  const post = (agent: Agent, url: string, data: Record<string, unknown>, key = randomUUID()) =>
    agent.post(url).set("origin", ORIGIN).set("Idempotency-Key", key).send(data);
  it("serialises family joins, prevents queue jumping, redacts credentials, and isolates demo admission", async () => {
    const platform = await signInPlatformAdmin(h);
    const { admin, templeId: id } = await createTempleWithAdmin(h, platform);
    const other = await createTempleWithAdmin(h, platform, "INFO_ONLY");
    await sql`update temples set status='ACTIVE' where id in (${id},${other.templeId})`;
    const clock = h.app.get(Clock);
    const now = vi.spyOn(clock, "now").mockReturnValue(new Date("2026-12-19T06:00:00Z"));
    const a = await signIn(h, uniqueEmail("queue")),
      b = await signIn(h, uniqueEmail("next"));
    const path = "/v1/me/demo-queue/" + id,
      gate = "/v1/temples/" + id + "/demo-queue";
    const read = async (agent: Agent) => DemoBoard.parse((await agent.get(path).expect(200)).body);
    const join = { action: "join", pax: 4 },
      key = randomUUID();
    await post(a, "/v1/me/demo-queue/" + other.templeId, join).expect(404);
    await expect(
      sql`insert into demo_queue(temple_id,day,number,pax,joined_at) values(${other.templeId},'2026-12-19',1,1,now())`,
    ).rejects.toThrow(/demo/i);
    await post(a, path, { ...join, pax: 11 }).expect(400);
    await Promise.all([post(a, path, join, key).expect(200), post(a, path, join, key).expect(200)]);
    await post(a, path, join).expect(409);
    await post(b, path, join).expect(200);
    const first = await read(a),
      second = await read(b);
    expect(second.mine?.ahead).toBe(4);
    expect(second.mine?.minutes).toBeNull();
    const scan = { action: "scan", ticket: first.mine!.ticket };
    const call = { action: "call", day: first.day, number: 1 };
    await post(b, path, { ...scan, action: "leave" }).expect(409);
    await post(a, gate, call).expect(403);
    await post(other.admin, gate, call).expect(403);
    expect((await admin.get(gate).expect(200)).body.mine).toBeNull();
    await post(admin, gate, scan).expect(409);
    await post(admin, gate, { ...call, number: 2 }).expect(409);
    await post(admin, gate, call).expect(200);
    await post(admin, gate, { ...call, number: 2 }).expect(409);
    const scans = await Promise.all([post(admin, gate, scan), post(admin, gate, scan)]);
    expect(scans.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await read(a)).served).toBe(4);
    await post(admin, gate, { ...call, number: 2 }).expect(200);
    now.mockReturnValue(new Date("2026-12-19T06:10:00Z"));
    await post(admin, gate, { action: "scan", ticket: second.mine!.ticket }).expect(409);
    expect((await read(b)).mine?.state).toBe("EXPIRED");
    await post(b, path, join).expect(200);
    const exported = AccountExport.parse((await b.get("/v1/me/export").expect(200)).body);
    expect(exported.demoQueue).toHaveLength(2);
    await b.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
    expect((await read(a)).waiting).toBe(0);
    expect(await sql`select id from demo_queue where temple_id=${id} and user_id is null`).toHaveLength(2);
  }, 60000);
});
