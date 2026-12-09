import { DarshanTypeSchedule } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Clock } from "../../common/clock.js";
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
import { ScheduleService } from "./application/schedule.service.js";

// 23:30 IST on Sunday 6 Dec 2026: all of "today's" slots are already in the past.
const NOW = new Date("2026-12-06T18:00:00Z");
const TYPE = {
  code: "general",
  nameEn: "General Darshan",
  nameHi: "सामान्य दर्शन",
  descriptionEn: "Free darshan in the main queue.",
  durationMinutes: 45,
  maxGroupSize: 6,
  bookingWindowDays: 7,
  cancellationCutoffMinutes: 120,
};
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const MORNING = {
  startTime: "06:00",
  endTime: "08:00",
  slotMinutes: 30,
  capacity: 100,
  validFrom: "2026-01-01",
};

describe("scheduling", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let clock: Clock;
  const setNow = (d: Date) => vi.spyOn(clock, "now").mockReturnValue(d);

  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 2 });
    platform = await signInPlatformAdmin(h);
    clock = h.app.get(Clock);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  async function setupType(admin: Agent, templeId: string) {
    const created = await admin
      .post(`/v1/temples/${templeId}/darshan-types`)
      .set("origin", ORIGIN)
      .send(TYPE)
      .expect(201);
    expect(created.body).toMatchObject({ status: "DRAFT", code: "general" });
    return created.body.id as string;
  }
  const slotCount = async (typeId: string, where = sql``) =>
    Number(
      (await sql`select count(*)::int as n from slots where darshan_type_id = ${typeId} ${where}`)[0]!.n,
    );

  it("generates slots on activation, idempotently, and applies exceptions", async () => {
    setNow(NOW);
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const base = `/v1/temples/${templeId}/darshan-types`;
    const typeId = await setupType(admin, templeId);

    const early = await admin
      .post(`${base}/${typeId}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(409);
    expect(early.body.title).toMatch(/at least one weekly time window/);

    await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, weekdays: EVERY_DAY })
      .expect(201);
    expect(await slotCount(typeId)).toBe(0); // DRAFT types have no slots

    const active = await admin
      .post(`${base}/${typeId}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(200);
    const schedule = DarshanTypeSchedule.parse(active.body);
    // Window 6–12 Dec; today's slots are past → 6 days × 4 slots.
    expect(schedule.lastChange).toMatchObject({
      from: "2026-12-06",
      to: "2026-12-12",
      created: 24,
      removed: 0,
    });
    expect(schedule.upcoming).toMatchObject({ openSlots: 24, needsReview: 0 });
    expect(await slotCount(typeId)).toBe(24);

    // Idempotent: materialising again changes nothing; the sweeper finds nothing to extend.
    const service = h.app.get(ScheduleService);
    const again = await service.rematerialise(typeId);
    expect(again).toMatchObject({ created: 0, updated: 0, removed: 0, flagged: 0 });
    // (The sweeper is global: types left by other suites may be extended, but never this one.)
    await service.sweep();
    const [through] =
      await sql`select materialised_through::text as d from darshan_types where id = ${typeId}`;
    expect(through!.d).toBe("2026-12-12");
    expect(await slotCount(typeId)).toBe(24);

    // Slots are in IST: first slot on 7 Dec starts 06:00 IST = 00:30 UTC.
    const day = await admin
      .get(`/v1/temples/${templeId}/slots?date=2026-12-07&darshanTypeId=${typeId}`)
      .expect(200);
    expect(day.body.items.map((s: { localStart: string }) => s.localStart)).toEqual([
      "06:00",
      "06:30",
      "07:00",
      "07:30",
    ]);
    expect(day.body.items[0]).toMatchObject({
      startsAt: "2026-12-07T00:30:00.000Z",
      capacity: 100,
      held: 0,
      booked: 0,
    });

    // Exceptions: closed, half capacity, custom evening timings.
    const exc = (body: object, status = 201) =>
      admin.post(`${base}/${typeId}/exceptions`).set("origin", ORIGIN).send(body).expect(status);
    await exc({ date: "2026-12-08", kind: "CLOSED", reason: "Closed for temple cleaning" });
    await exc({ date: "2026-12-09", kind: "CAPACITY", capacityPercent: 50, reason: "Renovation work" });
    const custom = await exc({
      date: "2026-12-10",
      kind: "CUSTOM",
      windows: [{ startTime: "18:00", endTime: "20:00", slotMinutes: 60, capacity: 30 }],
      reason: "Evening-only darshan for the festival",
    });
    expect(custom.body.exceptions).toHaveLength(3);
    await exc({ date: "2026-12-08", kind: "CLOSED", reason: "Duplicate date" }, 409);
    await exc({ date: "2026-12-01", kind: "CLOSED", reason: "In the past" }, 400);
    await exc({ date: "2026-12-11", kind: "CAPACITY", reason: "Missing percent" }, 400);

    expect(await slotCount(typeId, sql`and local_date = '2026-12-08'`)).toBe(0);
    const caps = await sql`select i.capacity from slots s join slot_inventory i on i.slot_id = s.id
                           where s.darshan_type_id = ${typeId} and s.local_date = '2026-12-09'`;
    expect(caps.map((r) => r.capacity)).toEqual([50, 50, 50, 50]);
    const evening = await admin.get(`/v1/temples/${templeId}/slots?date=2026-12-10`).expect(200);
    expect(
      evening.body.items.map((s: { localStart: string; capacity: number }) => [s.localStart, s.capacity]),
    ).toEqual([
      ["18:00", 30],
      ["19:00", 30],
    ]);

    // Removing the closure restores the weekly schedule for that date.
    const closure = custom.body.exceptions.find((e: { date: string }) => e.date === "2026-12-08");
    await admin.delete(`${base}/${typeId}/exceptions/${closure.id}`).set("origin", ORIGIN).expect(200);
    expect(await slotCount(typeId, sql`and local_date = '2026-12-08'`)).toBe(4);
  });

  it("rejects overlapping weekly windows in the API and in the database", async () => {
    setNow(NOW);
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const base = `/v1/temples/${templeId}/darshan-types`;
    const typeId = await setupType(admin, templeId);
    await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, weekdays: [1] })
      .expect(201);

    const overlap = await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, startTime: "07:30", endTime: "09:00", weekdays: [1, 2] })
      .expect(409);
    expect(overlap.body.title).toBe("Overlapping time window");
    // Nothing from the failed request was kept (one transaction).
    expect(
      Number(
        (await sql`select count(*)::int n from schedule_templates where darshan_type_id = ${typeId}`)[0]!.n,
      ),
    ).toBe(1);

    // Back-to-back windows, other weekdays and non-overlapping validity periods are fine.
    await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, startTime: "08:00", endTime: "09:00", weekdays: [1] })
      .expect(201);
    await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, weekdays: [2] })
      .expect(201);
    const sched = await admin.get(`${base}/${typeId}`).expect(200);
    const mon = sched.body.templates.find(
      (t: { weekday: number; startTime: string }) => t.weekday === 1 && t.startTime === "06:00",
    );
    await admin
      .put(`${base}/${typeId}/templates/${mon.id}`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, validTo: "2026-12-31" })
      .expect(200);
    await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, validFrom: "2027-01-01", capacity: 150, weekdays: [1] })
      .expect(201);

    // Invalid windows are rejected by validation before reaching the database.
    await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, endTime: "06:20", weekdays: [3] })
      .expect(400);

    // The exclusion constraint holds even for writes that bypass the API.
    await expect(
      sql`insert into schedule_templates (temple_id, darshan_type_id, weekday, start_minute, end_minute, slot_minutes, capacity, valid_from)
          values (${templeId}, ${typeId}, 2, 400, 500, 30, 10, '2026-06-01')`,
    ).rejects.toMatchObject({ code: "23P01" });
  });

  it("never deletes or under-sizes slots that are already taken; flags them for review", async () => {
    setNow(NOW);
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const base = `/v1/temples/${templeId}/darshan-types`;
    const typeId = await setupType(admin, templeId);
    const added = await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, weekdays: EVERY_DAY })
      .expect(201);
    await admin.post(`${base}/${typeId}/status`).set("origin", ORIGIN).send({ status: "ACTIVE" }).expect(200);

    // Simulate an existing booking (bookings arrive in M4).
    const [target] =
      await sql`select s.id from slots s where s.darshan_type_id = ${typeId} and s.local_date = '2026-12-11' order by s.starts_at limit 1`;
    await sql`update slot_inventory set booked = 60 where slot_id = ${target!.id}`;

    // Capacity can never drop below what is taken, even directly in the database.
    await expect(
      sql`update slot_inventory set capacity = 10 where slot_id = ${target!.id}`,
    ).rejects.toMatchObject({ code: "23514" });

    const templateIds = added.body.templates.map((t: { id: string }) => t.id);
    const reduced = await admin
      .put(`${base}/${typeId}/templates/${templateIds[5]}`) // Friday = 11 Dec
      .set("origin", ORIGIN)
      .send({ ...MORNING, capacity: 40 })
      .expect(200);
    expect(reduced.body.lastChange).toMatchObject({ flagged: 1 });
    const [kept] =
      await sql`select s.needs_review, s.review_reason, i.capacity from slots s join slot_inventory i on i.slot_id = s.id where s.id = ${target!.id}`;
    expect(kept).toMatchObject({ needs_review: true, capacity: 60 });
    expect(kept!.review_reason).toMatch(/below the 60/);

    // Deactivating removes empty future slots but keeps (closes) the booked one.
    const off = await admin
      .post(`${base}/${typeId}/status`)
      .set("origin", ORIGIN)
      .send({ status: "INACTIVE" })
      .expect(200);
    expect(off.body.lastChange).toMatchObject({ removed: 23 });
    const [closed] = await sql`select status, needs_review from slots where id = ${target!.id}`;
    expect(closed).toMatchObject({ status: "CLOSED", needs_review: true });
    expect(await slotCount(typeId)).toBe(1);

    const ack = await admin
      .post(`/v1/temples/${templeId}/slots/${target!.id}/acknowledge`)
      .set("origin", ORIGIN)
      .expect(200);
    expect(ack.body).toMatchObject({ needsReview: false, reviewReason: null, booked: 60 });
    await admin
      .post(`/v1/temples/${templeId}/slots/${target!.id}/acknowledge`)
      .set("origin", ORIGIN)
      .expect(404);

    const audit = await admin.get(`/v1/temples/${templeId}/audit?limit=20`).expect(200);
    const actions = audit.body.items.map((e: { action: string }) => e.action).reverse();
    expect(actions).toEqual(
      expect.arrayContaining([
        "schedule.darshan_type_created",
        "schedule.templates_added",
        "schedule.darshan_type_activated",
        "schedule.template_updated",
        "schedule.darshan_type_deactivated",
        "schedule.slot_review_acknowledged",
      ]),
    );
  });

  it("rolls the window forward day by day and catches up after downtime", async () => {
    setNow(NOW);
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const base = `/v1/temples/${templeId}/darshan-types`;
    const typeId = await setupType(admin, templeId);
    await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, weekdays: EVERY_DAY })
      .expect(201);
    await admin.post(`${base}/${typeId}/status`).set("origin", ORIGIN).send({ status: "ACTIVE" }).expect(200);
    const service = h.app.get(ScheduleService);

    setNow(new Date(NOW.getTime() + 3 * 86_400_000)); // three days later, worker was down
    expect(await service.sweep()).toBeGreaterThanOrEqual(1);
    const [row] = await sql`select materialised_through::text as d from darshan_types where id = ${typeId}`;
    expect(row!.d).toBe("2026-12-15");
    expect(await slotCount(typeId, sql`and local_date = '2026-12-15'`)).toBe(4);
    const [ext] =
      await sql`select after from audit_log where entity_id = ${typeId} and action = 'schedule.window_extended'`;
    expect(ext!.after).toMatchObject({ created: 12, to: "2026-12-15" });
    expect(await service.sweep()).toBe(0);
  });

  it("only allows schedules for NATIVE/DEMO temples and enforces roles and tenancy", async () => {
    setNow(NOW);
    const info = await platform.agent
      .post("/v1/admin/temples")
      .set("origin", ORIGIN)
      .send({
        slug: uniqueSlug(),
        name: "Info Temple",
        bookingMode: "INFO_ONLY",
        adminEmail: uniqueEmail("info"),
      })
      .expect(201);
    await h.dispatcher.runOnce();
    const infoAdminEmail = h.mailbox.sent.at(-1)!.to;
    const infoAdmin = await signIn(h, infoAdminEmail);
    await infoAdmin
      .post("/v1/invitations/accept")
      .set("origin", ORIGIN)
      .send({ token: invitationTokenFor(h, infoAdminEmail) })
      .expect(200);
    const refused = await infoAdmin
      .post(`/v1/temples/${info.body.id}/darshan-types`)
      .set("origin", ORIGIN)
      .send(TYPE)
      .expect(409);
    expect(refused.body.code).toBe("BOOKING_MODE_NOT_SUPPORTED");
    expect((await infoAdmin.get(`/v1/temples/${info.body.id}/schedule`).expect(200)).body).toMatchObject({
      schedulable: false,
    });

    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const typeId = await setupType(admin, templeId);
    await admin.post(`/v1/temples/${templeId}/darshan-types`).set("origin", ORIGIN).send(TYPE).expect(409); // duplicate code

    const invite = async (role: string) => {
      const email = uniqueEmail(role);
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email, role })
        .expect(204);
      await h.dispatcher.runOnce();
      const agent = await signIn(h, email);
      await agent
        .post("/v1/invitations/accept")
        .set("origin", ORIGIN)
        .send({ token: invitationTokenFor(h, email) })
        .expect(200);
      return agent;
    };
    const viewer = await invite("viewer");
    await viewer.get(`/v1/temples/${templeId}/darshan-types/${typeId}`).expect(200);
    await viewer
      .post(`/v1/temples/${templeId}/darshan-types/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, weekdays: [1] })
      .expect(403);
    const editor = await invite("content_editor");
    await editor.get(`/v1/temples/${templeId}/schedule`).expect(403);
    const manager = await invite("temple_manager");
    await manager
      .post(`/v1/temples/${templeId}/darshan-types/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, weekdays: [1] })
      .expect(201);

    // Another temple's admin cannot see or touch this temple's schedule, even with a valid type id.
    await infoAdmin.get(`/v1/temples/${templeId}/darshan-types/${typeId}`).expect(403);
    await infoAdmin.get(`/v1/temples/${info.body.id}/darshan-types/${typeId}`).expect(404);
  });

  it("serves public availability only for published schedulable temples, with buckets not counts", async () => {
    setNow(NOW);
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const [{ slug }] = (await sql`select slug from temples where id = ${templeId}`) as unknown as [
      { slug: string },
    ];
    const base = `/v1/temples/${templeId}/darshan-types`;
    const typeId = await setupType(admin, templeId);
    await admin
      .post(`${base}/${typeId}/templates`)
      .set("origin", ORIGIN)
      .send({ ...MORNING, weekdays: EVERY_DAY })
      .expect(201);
    await admin.post(`${base}/${typeId}/status`).set("origin", ORIGIN).send({ status: "ACTIVE" }).expect(200);
    await admin
      .post(`${base}/${typeId}/exceptions`)
      .set("origin", ORIGIN)
      .send({ date: "2026-12-08", kind: "CLOSED", reason: "Closed for temple cleaning" })
      .expect(201);
    const pub = request(h.app.getHttpServer());

    await pub.get(`/v1/catalog/temples/${slug}/darshan-types`).expect(404); // temple not published yet
    await sql`update temples set status = 'ACTIVE' where id = ${templeId}`;

    const types = await pub.get(`/v1/catalog/temples/${slug}/darshan-types?locale=hi`).expect(200);
    expect(types.body.items).toEqual([
      expect.objectContaining({ id: typeId, name: "सामान्य दर्शन", maxGroupSize: 6 }),
    ]);

    const day7 =
      await sql`select s.id from slots s where s.darshan_type_id = ${typeId} and s.local_date = '2026-12-07' order by s.starts_at`;
    await sql`update slot_inventory set booked = 100 where slot_id = ${day7[0]!.id}`;
    await sql`update slot_inventory set booked = 85 where slot_id = ${day7[1]!.id}`;

    const cal = await pub.get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/calendar`).expect(200);
    expect(cal.headers["cache-control"]).toContain("max-age=15");
    expect(cal.body.days).toHaveLength(7);
    expect(cal.body.days[0]).toMatchObject({ date: "2026-12-06", state: "NO_SLOTS" });
    expect(cal.body.days[1]).toMatchObject({ date: "2026-12-07", state: "AVAILABLE" });
    expect(cal.body.days[2]).toMatchObject({ state: "CLOSED", note: "Closed for temple cleaning" });

    const day = await pub
      .get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/availability?date=2026-12-07`)
      .expect(200);
    expect(
      day.body.slots.map((s: { localStart: string; state: string; remainingBucket: string }) => [
        s.localStart,
        s.state,
        s.remainingBucket,
      ]),
    ).toEqual([
      ["06:00", "FULL", "NONE"],
      ["06:30", "FILLING_FAST", "FEW"],
      ["07:00", "AVAILABLE", "MANY"],
      ["07:30", "AVAILABLE", "MANY"],
    ]);
    expect(JSON.stringify(day.body)).not.toMatch(/"capacity"|"booked"|"held"/);

    // Single slot for the booking page.
    const one = await pub.get(`/v1/catalog/slots/${day7[1]!.id}`).expect(200);
    expect(one.body).toMatchObject({
      localStart: "06:30",
      state: "FILLING_FAST",
      temple: { slug },
      darshanType: { maxGroupSize: 6 },
    });
    expect(JSON.stringify(one.body)).not.toMatch(/"capacity"|"booked"|"held"/);

    // Draft types and EXTERNAL_OFFICIAL temples are not exposed.
    await sql`update darshan_types set status = 'DRAFT' where id = ${typeId}`;
    await pub.get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/calendar`).expect(404);
    await pub.get(`/v1/catalog/slots/${day7[1]!.id}`).expect(404);
    await sql`update darshan_types set status = 'ACTIVE' where id = ${typeId}`;
    // A demo temple never becomes real in practice (trigger, ADR-046); bypass it here only to test the read path.
    await sql.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`update temples set booking_mode = 'EXTERNAL_OFFICIAL' where id = ${templeId}`;
    });
    await pub.get(`/v1/catalog/temples/${slug}/darshan-types`).expect(404);
  });
});
