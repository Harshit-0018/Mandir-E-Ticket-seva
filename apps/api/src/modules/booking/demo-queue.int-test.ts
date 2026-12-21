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
    const now = vi.spyOn(clock, "now").mockReturnValue(new Date("2026-12-19T00:00:00Z"));
    const a = await signIn(h, uniqueEmail("queue")),
      b = await signIn(h, uniqueEmail("next"));
    const base = `/v1/temples/${id}/darshan-types`;
    const type = await admin
      .post(base)
      .set("origin", ORIGIN)
      .send({
        code: "general",
        nameEn: "General Darshan",
        durationMinutes: 30,
        maxGroupSize: 4,
        bookingWindowDays: 7,
        cancellationCutoffMinutes: 10,
      })
      .expect(201);
    await admin
      .post(`${base}/${type.body.id}/templates`)
      .set("origin", ORIGIN)
      .send({
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        startTime: "06:00",
        endTime: "08:00",
        slotMinutes: 30,
        capacity: 16,
        validFrom: "2026-01-01",
      })
      .expect(201);
    await admin
      .post(`${base}/${type.body.id}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(200);
    const slotRows =
      await sql`select id, starts_at from slots where darshan_type_id = ${type.body.id} order by starts_at`;

    const reserve = async (agent: Agent) => {
      const held = await post(agent, "/v1/holds", { slotId: slotRows[0]!.id, pax: 4 }).expect(201);
      const booked = await post(agent, "/v1/bookings", {
        holdId: held.body.id,
        attendees: Array.from({ length: 4 }, (_, i) => ({ displayName: "Family " + i, ageBand: "ADULT" })),
      }).expect(201);
      return "/v1/me/demo-queue/" + booked.body.ref;
    };
    const path = await reserve(a),
      secondPath = await reserve(b),
      gate = "/v1/temples/" + id + "/demo-queue";
    const read = async (agent: Agent) =>
      DemoBoard.parse((await agent.get(agent === b ? secondPath : path).expect(200)).body);
    const join = { action: "join" },
      key = randomUUID();
    await post(a, "/v1/me/demo-queue/" + id, join).expect(400);
    await post(a, "/v1/me/demo-queue/AAAAAAAAAA", join).expect(404);
    await post(b, path, join).expect(404);
    await b.get(path).expect(404);
    await expect(
      sql`insert into demo_queue(temple_id,day,number,pax,joined_at) values(${other.templeId},'2026-12-19',1,1,now())`,
    ).rejects.toThrow(/demo/i);
    await post(a, path, { ...join, pax: 11 }).expect(400);
    await Promise.all([post(a, path, join, key).expect(200), post(a, path, join, key).expect(200)]);
    await post(a, path, join).expect(409);
    await post(b, secondPath, join).expect(200);
    const endpoint = "/v1/me/circle";
    await post(a, endpoint, { action: "create", alias: "One" }).expect(200);
    const circle = (await a.get(endpoint).expect(200)).body.circle.id;
    const invite = (await post(a, endpoint, { circle, action: "invite" }).expect(200)).body.invite;
    await post(b, endpoint, { action: "join", alias: "Two", code: invite.code }).expect(200);
    const [place] = await sql`select slug from temples where id=${id}`;
    const plan = {
      temples: [place!.slug],
      date: new Date(h.app.get(Clock).now().getTime() + 86400000).toISOString().slice(0, 10),
    };
    await post(b, endpoint, { circle, action: "suggest", plan }).expect(200);
    await post(b, endpoint, { circle, action: "plan", plan }).expect(403);
    await post(a, endpoint, { circle, action: "plan", plan }).expect(200);
    expect((await b.get(endpoint).expect(200)).body.circle.plan).toEqual(plan);
    const ref = path.split("/").at(-1)!;
    await post(b, endpoint, { circle, action: "share", ref }).expect(409);
    await post(a, endpoint, { circle, action: "share", ref }).expect(200);
    const shared = (await b.get(endpoint).expect(200)).body.circle;
    expect(shared.members[0].visit).toMatchObject({ queue: "WAITING", pax: 4, demo: true });
    expect(JSON.stringify(shared)).not.toContain(ref);
    expect(JSON.stringify(shared)).not.toContain("ticket");
    const first = await read(a),
      second = await read(b);
    expect(second.line).toBeUndefined();
    expect((await admin.get(gate).expect(200)).body.line).toMatchObject([
      { number: 1, pax: 4 },
      { number: 2, pax: 4 },
    ]);
    expect(second.mine?.ahead).toBe(4);
    expect(second.mine?.minutes).toBeNull();
    const scan = { action: "scan", ticket: first.mine!.ticket };
    const call = { action: "call", day: first.day, number: 1 };
    await post(b, secondPath, { ...scan, action: "leave" }).expect(409);
    await post(a, gate, call).expect(403);
    await post(other.admin, gate, call).expect(403);
    expect((await admin.get(gate).expect(200)).body.mine).toBeNull();
    await post(admin, gate, scan).expect(409);
    await post(admin, gate, { ...call, number: 2 }).expect(409);
    await post(admin, gate, call).expect(200);
    expect((await b.get(endpoint).expect(200)).body.circle.members[0].visit.queue).toBe("CALLED");
    await post(a, endpoint, { circle, action: "share", ref: null }).expect(200);
    expect((await b.get(endpoint).expect(200)).body.circle.members[0].visit).toBeNull();
    await post(admin, gate, { ...call, number: 2 }).expect(409);
    const scans = await Promise.all([post(admin, gate, scan), post(admin, gate, scan)]);
    expect(scans.map((r) => r.status).sort()).toEqual([200, 409]);
    await post(a, path, join).expect(409);
    expect((await read(a)).served).toBe(4);
    await post(admin, gate, { ...call, number: 2 }).expect(200);
    now.mockReturnValue(new Date("2026-12-19T00:10:00Z"));
    await post(admin, gate, { action: "scan", ticket: second.mine!.ticket }).expect(409);
    expect((await read(b)).mine?.state).toBe("EXPIRED");
    await post(b, secondPath, join).expect(200);
    const c = await signIn(h, uniqueEmail("cancelqueue"));
    const thirdPath = await reserve(c);
    await post(c, thirdPath, join).expect(200);
    await post(c, "/v1/bookings/" + thirdPath.split("/").at(-1) + "/cancel", {
      reason: "Plans changed",
    }).expect(200);
    await post(c, thirdPath, join).expect(404);
    expect((await admin.get(gate).expect(200)).body.waiting).toBe(1);
    const exported = AccountExport.parse((await b.get("/v1/me/export").expect(200)).body);
    expect(exported.demoQueue).toHaveLength(2);
    await b.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
    expect((await read(a)).waiting).toBe(0);
    expect(await sql`select id from demo_queue where temple_id=${id} and user_id is null`).toHaveLength(2);
  }, 60000);
});
