import { randomUUID } from "node:crypto";
import postgres from "postgres";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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
import { type CapturePushSender, PUSH_SENDER } from "../notifications/index.js";

// 05:30 IST on Monday 7 Dec 2026; the day's first slot is 06:00 IST.
const NOW = new Date("2026-12-07T00:00:00Z");
const token = () => `ExponentPushToken[${randomUUID().replace(/-/g, "").slice(0, 22)}]`;

describe("emergency mode (ADR-049)", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let push: CapturePushSender;

  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 2 });
    platform = await signInPlatformAdmin(h);
    push = h.app.get(PUSH_SENDER) as CapturePushSender;
  });
  beforeEach(() => vi.spyOn(h.app.get(Clock), "now").mockReturnValue(NOW));
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  /** Published DEMO temple with daily 06:00–08:00 slots. */
  async function demoTemple() {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    await sql`update temples set status = 'ACTIVE' where id = ${templeId}`;
    const [t] = await sql`select slug from temples where id = ${templeId}`;
    const base = `/v1/temples/${templeId}/darshan-types`;
    const type = await admin
      .post(base)
      .set("origin", ORIGIN)
      .send({
        code: "general",
        nameEn: "General Darshan",
        durationMinutes: 30,
        maxGroupSize: 4,
        bookingWindowDays: 7,
        cancellationCutoffMinutes: 60,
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
        capacity: 10,
        validFrom: "2026-01-01",
      })
      .expect(201);
    await admin
      .post(`${base}/${type.body.id}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(200);
    const slots =
      await sql`select id from slots where darshan_type_id = ${type.body.id} order by starts_at limit 2`;
    return {
      templeId,
      admin,
      slug: t!.slug as string,
      slotToday: slots[0]!.id as string,
      slotLater: slots[1]!.id as string,
    };
  }

  const hold = (agent: Agent, slotId: string) =>
    agent
      .post("/v1/holds")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ slotId, pax: 1 });

  async function book(agent: Agent, slotId: string): Promise<string> {
    const hd = await hold(agent, slotId).expect(201);
    const b = await agent
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ holdId: hd.body.id, attendees: [{ displayName: "Devotee", ageBand: "ADULT" }] })
      .expect(201);
    return b.body.ref as string;
  }

  it("stops bookings, shows the notice, tells today's devotees, and ends cleanly", async () => {
    const { templeId, admin, slug, slotToday, slotLater } = await demoTemple();
    const email = uniqueEmail("devotee");
    const devotee = await signIn(h, email);
    const phone = token();
    await devotee
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: phone, platform: "android" })
      .expect(204);
    const ref = await book(devotee, slotToday);
    await h.dispatcher.runOnce();
    const api = request(h.app.getHttpServer());

    // Too short a message is refused.
    await admin
      .post(`/v1/temples/${templeId}/emergency`)
      .set("origin", ORIGIN)
      .send({ message: "x" })
      .expect(400);
    const message = "Heavy rain: the queue is closed until further notice.";
    const started = await admin
      .post(`/v1/temples/${templeId}/emergency`)
      .set("origin", ORIGIN)
      .send({ message })
      .expect(201);
    expect(started.body).toMatchObject({ message, endedAt: null });
    // Only one at a time.
    await admin.post(`/v1/temples/${templeId}/emergency`).set("origin", ORIGIN).send({ message }).expect(409);

    // Devotees see it first, and bookings are stopped with the message as the reason.
    const status = await api.get(`/v1/catalog/temples/${slug}/status`).expect(200);
    expect(status.body.emergency).toMatchObject({ message });
    expect(status.body.pause.reason).toBe(message);
    const refused = await hold(devotee, slotLater).expect(409);
    expect(JSON.stringify(refused.body)).toContain(message);
    // The existing booking is untouched.
    const mine = await devotee.get(`/v1/bookings/${ref}`).expect(200);
    expect(mine.body.status).toBe("CONFIRMED");

    // Today's devotee gets a push and an email; counts are recorded.
    push.sent.length = 0;
    await h.dispatcher.runOnce();
    const note = push.sent.find((m) => m.to === phone);
    expect(note?.title).toMatch(/\[Demo\] ⚠️ Emergency at/);
    expect(note?.body).toContain(message);
    expect(note?.data).toEqual({ kind: "EMERGENCY", path: `/temples/${slug}` });
    expect(h.mailbox.latestTo(email)?.subject).toMatch(/Emergency at/);
    const dash = await admin.get(`/v1/temples/${templeId}/dashboard`).expect(200);
    expect(dash.body.emergency).toMatchObject({
      id: started.body.id,
      notified: { push: 1, email: 1, whatsapp: 0 },
    });

    // Ending lifts the pause and tells them bookings are open again.
    await admin
      .post(`/v1/temples/${templeId}/emergency/${started.body.id}/end`)
      .set("origin", ORIGIN)
      .send({ message: "Rain has stopped." })
      .expect(200);
    await admin
      .post(`/v1/temples/${templeId}/emergency/${started.body.id}/end`)
      .set("origin", ORIGIN)
      .send({})
      .expect(404);
    const after = await api.get(`/v1/catalog/temples/${slug}/status`).expect(200);
    expect(after.body.emergency).toBeNull();
    expect(after.body.pause).toBeNull();
    await hold(devotee, slotLater).expect(201);
    push.sent.length = 0;
    await h.dispatcher.runOnce();
    expect(push.sent.find((m) => m.to === phone)?.body).toContain("Bookings are open again");
    const list = await admin.get(`/v1/temples/${templeId}/emergency`).expect(200);
    expect(list.body.current).toBeNull();
    expect(list.body.recent[0]).toMatchObject({ endMessage: "Rain has stopped." });

    // Audited.
    const audit = await sql`select action from audit_log where temple_id = ${templeId}
      and action like 'operations.emergency%' order by at`;
    expect(audit.map((a) => a.action)).toEqual([
      "operations.emergency_started",
      "operations.emergency_ended",
    ]);
  });

  it("is for operations staff only, and the database allows one active emergency per temple", async () => {
    const { templeId } = await demoTemple();
    const stranger = await signIn(h, uniqueEmail("stranger"));
    await stranger
      .post(`/v1/temples/${templeId}/emergency`)
      .set("origin", ORIGIN)
      .send({ message: "Not allowed to do this" })
      .expect(403);
    const [u] = await sql`select id from users limit 1`;
    const [p1] = await sql`insert into booking_pauses (temple_id, starts_at, reason, created_by)
      values (${templeId}, now(), 'one', ${u!.id}) returning id`;
    await sql`insert into temple_emergencies (temple_id, message, pause_id, started_by)
      values (${templeId}, 'First emergency', ${p1!.id}, ${u!.id})`;
    await expect(
      sql`insert into temple_emergencies (temple_id, message, pause_id, started_by)
        values (${templeId}, 'Second emergency', ${p1!.id}, ${u!.id})`,
    ).rejects.toThrow(/temple_emergencies_one_active_uq/);
  });
});
