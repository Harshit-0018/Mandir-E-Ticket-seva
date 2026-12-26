import { randomUUID } from "node:crypto";
import { JoinRequestList, ProblemDetails, TempleAuthorisationList } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Agent,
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

const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const daysFromToday = (n: number) =>
  new Date(Date.now() + 330 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);

const permission = (over: Record<string, unknown> = {}) => ({
  scope: "BOOKING",
  signatoryName: "Shri R. Sharma",
  signatoryRole: "Executive Officer",
  documentRef: "Letter 12/2026, Drive › Temples › Pilot",
  signedOn: today(),
  ...over,
});

describe("pilot readiness (ADR-046)", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { email: string; agent: Agent };

  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 2 });
    platform = await signInPlatformAdmin(h);
  });
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  /** A real, information-only temple with its own admin. */
  async function realTemple() {
    const adminEmail = uniqueEmail("tadmin");
    const res = await platform.agent
      .post("/v1/admin/temples")
      .set("origin", ORIGIN)
      .send({ slug: uniqueSlug(), name: "Pilot Mandir", bookingMode: "INFO_ONLY", adminEmail })
      .expect(201);
    const templeId = res.body.id as string;
    await h.dispatcher.runOnce();
    const admin = await signIn(h, adminEmail);
    await admin
      .post("/v1/invitations/accept")
      .set("origin", ORIGIN)
      .send({ token: invitationTokenFor(h, adminEmail) })
      .expect(200);
    await sql`update temples set status = 'ACTIVE' where id = ${templeId}`;
    return { templeId, admin };
  }
  const anon = () => request(h.app.getHttpServer());
  const base = (id: string) => `/v1/admin/temples/${id}`;
  const switchTo = (id: string, bookingMode: string) =>
    platform.agent
      .put(`${base(id)}/booking-mode`)
      .set("origin", ORIGIN)
      .send({ bookingMode });

  it("refuses NATIVE at creation and without a recorded permission, in the API and in the database", async () => {
    const created = await platform.agent
      .post("/v1/admin/temples")
      .set("origin", ORIGIN)
      .send({ slug: uniqueSlug(), name: "Native Mandir", bookingMode: "NATIVE" })
      .expect(409);
    expect(ProblemDetails.parse(created.body).code).toBe("TEMPLE_NOT_AUTHORISED");

    const { templeId } = await realTemple();
    const res = await switchTo(templeId, "NATIVE").expect(409);
    expect(ProblemDetails.parse(res.body).code).toBe("TEMPLE_NOT_AUTHORISED");
    await expect(sql`update temples set booking_mode = 'NATIVE' where id = ${templeId}`).rejects.toThrow(
      /booking authorisation/,
    );
    // Demo temples never become real (and the reverse).
    await expect(sql`update temples set booking_mode = 'DEMO' where id = ${templeId}`).rejects.toThrow(
      /demo/,
    );
  });

  it("records a permission, switches booking on, keeps the record, and protects the last permission", async () => {
    const { templeId } = await realTemple();
    const rec = await platform.agent
      .post(`${base(templeId)}/authorisations`)
      .set("origin", ORIGIN)
      .send(permission({ validUntil: daysFromToday(365) }))
      .expect(201);
    expect(rec.body).toMatchObject({ state: "ACTIVE", scope: "BOOKING", recordedBy: platform.email });

    const on = await switchTo(templeId, "NATIVE").expect(200);
    expect(on.body.bookingMode).toBe("NATIVE");
    const list = TempleAuthorisationList.parse(
      (await platform.agent.get(`${base(templeId)}/authorisations`).expect(200)).body,
    );
    expect(list).toMatchObject({ bookingMode: "NATIVE", bookingAuthorised: true });

    // Revoking the only permission while booking is on is refused; switch off first.
    const refuse = await platform.agent
      .post(`${base(templeId)}/authorisations/${rec.body.id}/revoke`)
      .set("origin", ORIGIN)
      .send({ reason: "Pilot ended" })
      .expect(409);
    expect(ProblemDetails.parse(refuse.body).code).toBe("CONFLICT");
    await switchTo(templeId, "INFO_ONLY").expect(200);
    const revoked = await platform.agent
      .post(`${base(templeId)}/authorisations/${rec.body.id}/revoke`)
      .set("origin", ORIGIN)
      .send({ reason: "Pilot ended" })
      .expect(200);
    expect(revoked.body).toMatchObject({ state: "REVOKED", revokeReason: "Pilot ended" });

    // Records are never edited or deleted.
    await expect(sql`delete from temple_authorisations where id = ${rec.body.id}`).rejects.toThrow(/kept/);
    await expect(
      sql`update temple_authorisations set document_ref = 'changed' where id = ${rec.body.id}`,
    ).rejects.toThrow(/cannot be edited/);

    const audit = await sql`select action from audit_log where temple_id = ${templeId} order by at`;
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        "temple.authorisation_recorded",
        "temple.booking_mode_changed",
        "temple.authorisation_revoked",
      ]),
    );
  });

  it("validates input, refuses demo temples, and only platform admins may record permissions", async () => {
    const { templeId, admin } = await realTemple();
    await platform.agent
      .post(`${base(templeId)}/authorisations`)
      .set("origin", ORIGIN)
      .send(permission({ signedOn: daysFromToday(3) }))
      .expect(400);
    await platform.agent
      .post(`${base(templeId)}/authorisations`)
      .set("origin", ORIGIN)
      .send(permission({ signedOn: daysFromToday(-10), validUntil: daysFromToday(-20) }))
      .expect(400);
    await admin
      .post(`${base(templeId)}/authorisations`)
      .set("origin", ORIGIN)
      .send(permission())
      .expect(403);
    await admin
      .put(`${base(templeId)}/booking-mode`)
      .set("origin", ORIGIN)
      .send({ bookingMode: "NATIVE" })
      .expect(403);

    const demo = await platform.agent
      .post("/v1/admin/temples")
      .set("origin", ORIGIN)
      .send({ slug: uniqueSlug(), name: "Demo", bookingMode: "DEMO" })
      .expect(201);
    await platform.agent
      .post(`${base(demo.body.id)}/authorisations`)
      .set("origin", ORIGIN)
      .send(permission())
      .expect(422);
    await switchTo(demo.body.id, "NATIVE").expect(422);
  });

  it("takes bookings only while the permission is active; expiry stops new holds", async () => {
    const { templeId, admin } = await realTemple();
    await platform.agent
      .post(`${base(templeId)}/authorisations`)
      .set("origin", ORIGIN)
      .send(permission({ signedOn: daysFromToday(-30) }))
      .expect(201);
    await switchTo(templeId, "NATIVE").expect(200);

    const types = `/v1/temples/${templeId}/darshan-types`;
    const type = await admin
      .post(types)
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
      .post(`${types}/${type.body.id}/templates`)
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
      .post(`${types}/${type.body.id}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(200);
    const slots = (await sql`
      select id from slots where darshan_type_id = ${type.body.id} and starts_at > now() + interval '1 day'
      order by starts_at limit 2`) as unknown as { id: string }[];
    expect(slots.length).toBe(2);

    const devotee = await signIn(h, uniqueEmail("devotee"));
    const hold = (slotId: string) =>
      devotee
        .post("/v1/holds")
        .set("origin", ORIGIN)
        .set("idempotency-key", randomUUID())
        .send({ slotId, pax: 1 });
    await hold(slots[0]!.id).expect(201);

    // The permission runs out (simulated by moving its date back with triggers off, as time passing would).
    await sql.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`update temple_authorisations set valid_until = ${daysFromToday(-1)} where temple_id = ${templeId}`;
    });
    const refused = await hold(slots[1]!.id).expect(409);
    expect(ProblemDetails.parse(refused.body).code).toBe("TEMPLE_NOT_AUTHORISED");
    const list = TempleAuthorisationList.parse(
      (await platform.agent.get(`${base(templeId)}/authorisations`).expect(200)).body,
    );
    expect(list.bookingAuthorised).toBe(false);
    expect(list.items[0]!.state).toBe("EXPIRED");
  });

  it("accepts join requests from the website, emails platform admins, and lets staff track them", async () => {
    const email = uniqueEmail("trustee");
    const body = {
      templeName: "Shri Hanuman Mandir",
      city: "Nagpur",
      state: "Maharashtra",
      contactName: "Anil Deshmukh",
      contactRole: "Trustee",
      email,
      phone: "+91 98765 43210",
      interests: ["BOOKING", "CROWD_DASHBOARD"],
      message: "About 5,000 visitors on Tuesdays.",
      locale: "hi",
      consent: true,
    };
    // Public: no sign-in needed.
    await anon().post("/v1/temple-requests").set("origin", ORIGIN).send(body).expect(202);
    await h.dispatcher.runOnce();
    const mail = h.mailbox.sent.find(
      (m) => m.to === platform.email && m.subject.includes("Shri Hanuman Mandir"),
    );
    expect(mail?.text).toContain("Nagpur");

    // Consent is required; honeypot submissions are dropped silently; at most 3 per email per day.
    await anon()
      .post("/v1/temple-requests")
      .set("origin", ORIGIN)
      .send({ ...body, consent: false })
      .expect(400);
    const bot = uniqueEmail("bot");
    await anon()
      .post("/v1/temple-requests")
      .set("origin", ORIGIN)
      .send({ ...body, email: bot, website: "" })
      .expect(202);
    await anon()
      .post("/v1/temple-requests")
      .set("origin", ORIGIN)
      .send({ ...body, email: uniqueEmail("bot2"), website: "http://spam" })
      .expect(400);
    await anon().post("/v1/temple-requests").set("origin", ORIGIN).send(body).expect(202);
    await anon().post("/v1/temple-requests").set("origin", ORIGIN).send(body).expect(202);
    const limited = await anon().post("/v1/temple-requests").set("origin", ORIGIN).send(body).expect(429);
    expect(ProblemDetails.parse(limited.body).code).toBe("RATE_LIMITED");

    const list = JoinRequestList.parse(
      (await platform.agent.get("/v1/admin/temple-requests?status=NEW").expect(200)).body,
    );
    const mine = list.items.find((r) => r.email === email)!;
    expect(mine).toMatchObject({
      templeName: "Shri Hanuman Mandir",
      interests: ["BOOKING", "CROWD_DASHBOARD"],
    });
    const upd = await platform.agent
      .patch(`/v1/admin/temple-requests/${mine.id}`)
      .set("origin", ORIGIN)
      .send({ status: "CONTACTED", staffNote: "Called on Monday" })
      .expect(200);
    expect(upd.body).toMatchObject({ status: "CONTACTED", staffNote: "Called on Monday" });

    const path = "/v1/admin/temple-requests/" + mine.id;
    const update = (body: Record<string, unknown>) =>
      platform.agent
        .patch(path)
        .set("origin", ORIGIN)
        .send({ status: "CONTACTED", staffNote: "Called on Monday", ...body });
    const followUp = { action: "DEMO", date: daysFromToday(1) };
    await update({ followUp: { ...followUp, date: "2026-02-31" } }).expect(400);
    const scheduled = await update({ followUp, expectedUpdatedAt: upd.body.updatedAt }).expect(200);
    expect(scheduled.body.followUp).toEqual(followUp);
    await update({ expectedUpdatedAt: upd.body.updatedAt }).expect(409);
    await update({ followUp, status: "CLOSED" }).expect(409);
    const result = await update({
      completed: true,
      followUp: { action: "MEETING", date: daysFromToday(2) },
    }).expect(200);
    expect(result.body.activity[0]).toMatchObject({ completed: "DEMO", scheduled: { action: "MEETING" } });
    expect(JSON.stringify(result.body.activity)).not.toContain("Called on Monday");
    const done = await update({ status: "ONBOARDED" }).expect(200);
    expect(done.body.followUp).toBeNull();
    await update({ completed: true }).expect(409);
    // Devotees cannot read requests.
    const devotee = await signIn(h, uniqueEmail("devotee"));
    await devotee.get("/v1/admin/temple-requests").expect(403);
    await devotee.patch(path).set("origin", ORIGIN).send({ status: "NEW", followUp }).expect(403);
  });
});
