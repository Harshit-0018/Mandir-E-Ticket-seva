import { randomUUID } from "node:crypto";
import { AccountExport, TempleReport } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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

// 23:30 IST on Sunday 6 Dec 2026.
const NOW = new Date("2026-12-06T18:00:00Z");
const key = () => randomUUID();
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ displayName: `Pilgrim ${i + 1}`, ageBand: "ADULT" }));

describe("account rights (export, deletion) and temple reports", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let clock: Clock;
  const setNow = (d: Date) => vi.spyOn(clock, "now").mockReturnValue(d);

  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 4 });
    platform = await signInPlatformAdmin(h);
    clock = h.app.get(Clock);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  /** Active DEMO temple, daily 06:00–08:00, 30-minute slots of `capacity`. */
  async function setupTemple(capacity = 10) {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    await sql`update temples set status = 'ACTIVE' where id = ${templeId}`;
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
        cancellationCutoffMinutes: 120,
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
        capacity,
        validFrom: "2026-01-01",
      })
      .expect(201);
    await admin
      .post(`${base}/${type.body.id}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(200);
    const slots =
      (await sql`select id from slots where darshan_type_id = ${type.body.id} order by starts_at`) as unknown as {
        id: string;
      }[];
    return { templeId, admin, slots };
  }

  async function book(agent: Agent, slotId: string, pax: number): Promise<string> {
    const hold = await agent
      .post("/v1/holds")
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({ slotId, pax })
      .expect(201);
    const b = await agent
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({ holdId: hold.body.id, attendees: people(pax) })
      .expect(201);
    return b.body.ref as string;
  }

  const inventory = async (slotId: string) =>
    (await sql`select held, booked from slot_inventory where slot_id = ${slotId}`)[0] as {
      held: number;
      booked: number;
    };

  it("exports everything held about the person, and only theirs", async () => {
    setNow(NOW);
    const { slots } = await setupTemple();
    const email = uniqueEmail("exporter");
    const me = await signIn(h, email);
    await me.patch("/v1/me").set("origin", ORIGIN).send({ name: "Asha" }).expect(200);
    const ref = await book(me, slots[0]!.id, 2);
    await book(await signIn(h, uniqueEmail("other")), slots[1]!.id, 1);

    const res = await me.get("/v1/me/export").expect(200);
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="mandir-darshan-seva-my-data-/);
    expect(res.headers["cache-control"]).toBe("no-store");
    const data = AccountExport.parse(res.body);
    expect(data.profile).toMatchObject({ email, name: "Asha", preferredLocale: "en" });
    expect(data.bookings).toHaveLength(1);
    expect(data.bookings[0]).toMatchObject({
      ref,
      status: "CONFIRMED",
      pax: 2,
      darshanType: "General Darshan",
      date: "2026-12-07",
      start: "06:00",
      end: "06:30",
    });
    expect(data.bookings[0]!.attendees.map((a) => a.name)).toEqual(["Pilgrim 1", "Pilgrim 2"]);
    await request(h.app.getHttpServer()).get("/v1/me/export").expect(401);
  });

  it("deletes an account: cancels upcoming bookings, releases holds, erases identity and signs out", async () => {
    setNow(NOW);
    const { slots } = await setupTemple();
    const email = uniqueEmail("leaver");
    const me = await signIn(h, email);
    await me.patch("/v1/me").set("origin", ORIGIN).send({ name: "Ravi" }).expect(200);
    const ref = await book(me, slots[0]!.id, 3);
    // An open hold on another slot is released too.
    await me
      .post("/v1/holds")
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({ slotId: slots[1]!.id, pax: 2 })
      .expect(201);
    expect(await inventory(slots[0]!.id)).toMatchObject({ booked: 3 });
    expect(await inventory(slots[1]!.id)).toMatchObject({ held: 2 });
    const userId = ((await sql`select id from users where email = ${email}`)[0] as { id: string }).id;

    // Confirmation is required, and a foreign origin is refused.
    await me.delete("/v1/me").set("origin", ORIGIN).send({}).expect(400);
    await me.delete("/v1/me").set("origin", "https://evil.example").send({ confirm: "DELETE" }).expect(403);

    const del = await me.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
    expect(del.headers["clear-site-data"]).toBe('"cookies"');

    // Places are back for others; the booking stays as an anonymous, cancelled record.
    expect(await inventory(slots[0]!.id)).toMatchObject({ booked: 0 });
    expect(await inventory(slots[1]!.id)).toMatchObject({ held: 0 });
    const [b] = await sql`select status, cancel_reason, id from bookings where ref = ${ref}`;
    expect(b).toMatchObject({ status: "CANCELLED_BY_USER", cancel_reason: "ACCOUNT_DELETED" });
    const names = await sql`select display_name from booking_attendees where booking_id = ${b!.id}`;
    expect(names.map((n) => n.display_name)).toEqual(["(removed)", "(removed)", "(removed)"]);
    expect((await sql`select count(*)::int as n from idempotency_keys where user_id = ${userId}`)[0]!.n).toBe(
      0,
    );

    // Nothing identifies the person any more; every session is gone.
    const [u] = await sql`select email, name, deleted_at from users where id = ${userId}`;
    expect(u).toMatchObject({ email: `deleted-${userId}@deleted.invalid`, name: "" });
    expect(u!.deleted_at).not.toBeNull();
    expect((await sql`select count(*)::int as n from sessions where user_id = ${userId}`)[0]!.n).toBe(0);
    await me.get("/v1/me").expect(401);

    // Audited without the email.
    const [audit] =
      await sql`select actor_id, actor_email, after from audit_log where action = 'user.deleted' and entity_id = ${userId}`;
    expect(audit).toMatchObject({
      actor_id: userId,
      actor_email: null,
      after: { cancelledBookings: 1, releasedHolds: 1 },
    });
    const [cancelAudit] =
      await sql`select actor_email from audit_log where action = 'booking.cancelled_by_user' and entity_id = ${b!.id}::text`;
    expect(cancelAudit!.actor_email).toBeNull();

    // The same email can sign up again as a brand-new person.
    const again = await signIn(h, email);
    const fresh = await again.get("/v1/me").expect(200);
    expect(fresh.body.id).not.toBe(userId);
    expect((await again.get("/v1/me/bookings").expect(200)).body.items).toEqual([]);
  });

  it("keeps a booking that already started, and the database refuses a 'deleted' row that still identifies someone", async () => {
    setNow(NOW);
    const { slots } = await setupTemple();
    const me = await signIn(h, uniqueEmail("late"));
    const ref = await book(me, slots[0]!.id, 1);
    // The slot (06:00 on 7 Dec) has started by the time the account is deleted.
    setNow(new Date("2026-12-07T00:45:00Z"));
    await me.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
    const [b] = await sql`select status from bookings where ref = ${ref}`;
    expect(b!.status).toBe("CONFIRMED");

    const someone = uniqueEmail("someone");
    await signIn(h, someone);
    await expect(sql`update users set deleted_at = now() where email = ${someone}`).rejects.toThrow(
      /users_deleted_anonymous/,
    );
  });

  it("refuses to delete an account that still has temple or platform staff access", async () => {
    const { admin } = await createTempleWithAdmin(h, platform);
    const r = await admin.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(409);
    expect(r.body.code).toBe("ACCOUNT_HAS_STAFF_ACCESS");
    expect(
      (await platform.agent.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(409))
        .body.code,
    ).toBe("ACCOUNT_HAS_STAFF_ACCESS");
    await admin.get("/v1/me").expect(200);
  });

  it("reports daily totals for a temple, as JSON or CSV, with no personal data", async () => {
    setNow(NOW);
    const { templeId, admin, slots } = await setupTemple(10);
    const devotee = await signIn(h, uniqueEmail("rep"));
    await book(devotee, slots[0]!.id, 3);
    const cancelRef = await book(await signIn(h, uniqueEmail("rep2")), slots[1]!.id, 2);
    await sql`update bookings set status = 'CANCELLED_BY_USER', cancelled_at = now() where ref = ${cancelRef}`;
    // Two staff crowd reports on 7 Dec (IST).
    await admin
      .post(`/v1/temples/${templeId}/crowd/observations`)
      .set("origin", ORIGIN)
      .send({ metric: "WAIT_MINUTES", value: 20, observedAt: "2026-12-06T17:00:00Z" })
      .expect(201);
    setNow(new Date("2026-12-07T02:00:00Z"));
    await admin
      .post(`/v1/temples/${templeId}/crowd/observations`)
      .set("origin", ORIGIN)
      .send({ metric: "WAIT_MINUTES", value: 40 })
      .expect(201);

    const url = `/v1/temples/${templeId}/reports/daily?from=2026-12-06&to=2026-12-07`;
    const report = TempleReport.parse((await admin.get(url).expect(200)).body);
    expect(report.rows.map((r) => r.date)).toEqual(["2026-12-06", "2026-12-07"]);
    const day = report.rows[1]!;
    expect(day).toMatchObject({
      slots: 4,
      capacity: 40,
      bookings: 1,
      bookedPax: 3,
      cancelled: 1,
      admitted: 0,
    });
    expect(report.rows[0]).toMatchObject({ crowdReports: 1, avgReportedWaitMinutes: 20 });
    expect(day).toMatchObject({ crowdReports: 1, avgReportedWaitMinutes: 40 });
    // 6 Dec has no slots: the window opened only for slots that had not started.
    expect(report.totals).toMatchObject({
      slots: 4,
      bookedPax: 3,
      crowdReports: 2,
      avgReportedWaitMinutes: 30,
    });
    expect(report.crowdDataClass).toBe("OBSERVED");
    expect(JSON.stringify(report)).not.toContain("Pilgrim");

    const csv = await admin.get(`${url}&format=csv`).expect(200);
    expect(csv.headers["content-type"]).toMatch(/^text\/csv/);
    expect(csv.text.split("\r\n")[2]).toBe("2026-12-07,4,40,1,3,1,0,0,1,40,OBSERVED");

    expect(
      (await admin.get(`/v1/temples/${templeId}/reports/daily?from=2026-01-01&to=2026-12-31`).expect(400))
        .body.code,
    ).toBe("REPORT_RANGE_TOO_LONG");
    // Other people, including devotees and other temples' staff, cannot read it.
    await devotee.get(url).expect(403);
    const other = await createTempleWithAdmin(h, platform);
    await other.admin.get(url).expect(403);
  });
});
