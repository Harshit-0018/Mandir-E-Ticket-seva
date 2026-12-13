import { randomUUID } from "node:crypto";
import { BookingPass, OfflinePack, OpsDashboard, PASS_IMPLICIT_ASSERTION, ScanOutcome } from "@mds/contracts";
import postgres from "postgres";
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
} from "../../test-support/harness.js";
import { BookingService } from "../booking/index.js";
import {
  privateKeyFromSeed,
  publicKeyFromRaw,
  rawPublicKey,
  signV4,
  verifyV4,
} from "../passes/domain/paseto.js";

// 23:30 IST on Sunday 6 Dec 2026; the first slot used below is Monday 7 Dec 06:00–06:30 IST (00:30 UTC).
const NOW = new Date("2026-12-06T18:00:00Z");
const SLOT_START = new Date("2026-12-07T00:30:00Z");
const MIN = 60_000;
const key = () => randomUUID();

describe("ticketing", () => {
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

  /** Published DEMO temple, active daily schedule, one gate, and a gate-staff member. */
  async function setupTemple() {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    await sql`update temples set status = 'ACTIVE' where id = ${templeId}`;
    const [gate] =
      await sql`insert into temple_gates (temple_id, key, name, accessible) values (${templeId}, 'main', 'Main gate', true) returning id`;
    const base = `/v1/temples/${templeId}/darshan-types`;
    const type = await admin
      .post(base)
      .set("origin", ORIGIN)
      .send({
        code: "general",
        nameEn: "General Darshan",
        durationMinutes: 30,
        maxGroupSize: 6,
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
        capacity: 50,
        validFrom: "2026-01-01",
      })
      .expect(201);
    await admin
      .post(`${base}/${type.body.id}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(200);
    const [slot] =
      await sql`select id from slots where darshan_type_id = ${type.body.id} and starts_at = ${SLOT_START}`;

    const invite = async (role: string) => {
      const email = uniqueEmail(role);
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email, role })
        .expect(204);
      await h.dispatcher.runOnce();
      const token = invitationTokenFor(h, email);
      const agent = await signIn(h, email);
      await agent.post("/v1/invitations/accept").set("origin", ORIGIN).send({ token }).expect(200);
      return agent;
    };
    return {
      templeId,
      admin,
      gateId: gate!.id as string,
      slotId: slot!.id as string,
      invite,
      gateStaff: await invite("gate_staff"),
    };
  }

  async function book(slotId: string, pax: number, email = uniqueEmail("pilgrim")) {
    const devotee = await signIn(h, email);
    const hold = await devotee
      .post("/v1/holds")
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({ slotId, pax })
      .expect(201);
    const attendees = Array.from({ length: pax }, (_, i) => ({
      displayName: `Pilgrim ${i + 1}`,
      ageBand: "ADULT",
    }));
    const b = await devotee
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({ holdId: hold.body.id, attendees })
      .expect(201);
    return { devotee, email, ref: b.body.ref as string };
  }
  const verify = (agent: Agent, templeId: string, code: string, gateId?: string) =>
    agent
      .post(`/v1/temples/${templeId}/check-ins/verify`)
      .set("origin", ORIGIN)
      .send({ code, ...(gateId ? { gateId } : {}) });
  const admit = (agent: Agent, templeId: string, code: string, n: number, k = key(), gateId?: string) =>
    agent
      .post(`/v1/temples/${templeId}/check-ins`)
      .set("origin", ORIGIN)
      .set("idempotency-key", k)
      .send({ code, admit: n, ...(gateId ? { gateId } : {}) });

  it("issues a signed pass (page and email) and admits a group in parts, exactly once", async () => {
    setNow(NOW);
    const t = await setupTemple();
    const { devotee, email, ref } = await book(t.slotId, 3);

    const pass = BookingPass.parse((await devotee.get(`/v1/bookings/${ref}/pass`).expect(200)).body);
    expect(pass.token.startsWith("v4.public.")).toBe(true);
    expect(pass).toMatchObject({
      ref,
      demo: true,
      validFrom: "2026-12-07T00:00:00.000Z",
      validUntil: "2026-12-07T02:00:00.000Z",
    });
    expect((await devotee.get(`/v1/bookings/${ref}/pass`).expect(200)).body.token).toBe(pass.token); // deterministic
    expect(pass.token.length).toBeLessThan(300);
    const payload = Buffer.from(pass.token.split(".")[2]!, "base64url").subarray(0, -64).toString();
    expect(JSON.parse(payload)).toEqual({ bid: ref, pax: 3, iat: expect.any(String), exp: pass.validUntil }); // no personal data
    await (await signIn(h, uniqueEmail("other"))).get(`/v1/bookings/${ref}/pass`).expect(404);

    // The confirmation email carries the same pass as an inline QR image.
    await h.dispatcher.runOnce();
    const mail = h.mailbox.latestTo(email)!;
    expect(mail.attachments).toEqual([
      expect.objectContaining({ filename: `pass-${ref}.png`, contentType: "image/png", cid: "pass-qr" }),
    ]);
    expect(mail.attachments![0]!.content.subarray(1, 4).toString()).toBe("PNG");
    expect(mail.html).toContain('src="cid:pass-qr"');

    // At the gate, 10 minutes before the slot.
    setNow(new Date(SLOT_START.getTime() - 10 * MIN));
    const v = ScanOutcome.parse(
      (await verify(t.gateStaff, t.templeId, pass.token, t.gateId).expect(200)).body,
    );
    expect(v).toMatchObject({
      result: "VALID",
      method: "QR",
      admittedNow: null,
      booking: { ref, pax: 3, admitted: 0, remaining: 3, demo: true },
    });
    expect(v.booking!.attendees).toHaveLength(3);

    const k = key();
    const first = await admit(t.gateStaff, t.templeId, pass.token, 2, k, t.gateId).expect(200);
    expect(first.body).toMatchObject({
      result: "VALID",
      admittedNow: 2,
      booking: { admitted: 2, remaining: 1 },
    });
    const replay = await admit(t.gateStaff, t.templeId, pass.token, 2, k, t.gateId).expect(200);
    expect(replay.headers["idempotent-replayed"]).toBe("true");
    expect((await admit(t.gateStaff, t.templeId, pass.token, 2).expect(422)).body.detail).toMatch(
      /Only 1 person is left/,
    );

    // The rest of the group arrives later; staff type the reference instead of scanning.
    const manual = await admit(
      t.gateStaff,
      t.templeId,
      `${ref.slice(0, 5).toLowerCase()}-${ref.slice(5)}`,
      1,
    ).expect(200);
    expect(manual.body).toMatchObject({
      result: "VALID",
      method: "MANUAL",
      admittedNow: 1,
      booking: { admitted: 3, remaining: 0 },
    });
    const again = ScanOutcome.parse((await verify(t.gateStaff, t.templeId, pass.token).expect(200)).body);
    expect(again).toMatchObject({ result: "ALREADY_USED", booking: { remaining: 0 } });
    expect(again.firstAdmittedAt).not.toBeNull();
    expect((await admit(t.gateStaff, t.templeId, pass.token, 1).expect(200)).body.result).toBe(
      "ALREADY_USED",
    );

    // Admissions show in the temple's bookings list and the audit log; the booking can no longer be cancelled.
    const list = await t.admin.get(`/v1/temples/${t.templeId}/bookings?date=2026-12-07`).expect(200);
    expect(list.body.totals).toMatchObject({ confirmedPax: 3, admitted: 3 });

    // The operations dashboard shows the session filling up and the recent admissions.
    const dash = OpsDashboard.parse(
      (await t.admin.get(`/v1/temples/${t.templeId}/dashboard`).expect(200)).body,
    );
    expect(dash.admittedLast15m).toBe(3);
    expect(dash.sessions.find((s) => s.slotId === t.slotId)).toMatchObject({ people: 3, admitted: 3 });
    expect(dash.sessions.find((s) => s.slotId === t.slotId)!.darshanTypeName).not.toBe("");
    expect((await devotee.get(`/v1/bookings/${ref}`).expect(200)).body).toMatchObject({
      admitted: 3,
      cancellable: false,
    });
    await devotee
      .post(`/v1/bookings/${ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({})
      .expect(409);
    const audit =
      await sql`select after from audit_log where action = 'checkin.admitted' and temple_id = ${t.templeId} order by at`;
    expect(audit.map((a) => (a.after as { admitted: number }).admitted)).toEqual([2, 1]);
    const scans =
      await sql`select result, admitted, method, gate_id from check_ins where temple_id = ${t.templeId} order by scanned_at`;
    expect(scans.map((s) => `${s.result}:${s.admitted}:${s.method}`)).toEqual([
      "VALID:2:QR",
      "VALID:1:MANUAL",
      "ALREADY_USED:0:QR",
      "ALREADY_USED:0:QR",
    ]);
    expect(scans[0]!.gate_id).toBe(t.gateId);
  });

  it("refuses invalid, foreign, cancelled, early and late passes, and logs each refusal", async () => {
    setNow(NOW);
    const t = await setupTemple();
    const other = await setupTemple();
    const a = await book(t.slotId, 1);
    const tokenA = (await a.devotee.get(`/v1/bookings/${a.ref}/pass`).expect(200)).body.token as string;
    const foreign = await book(other.slotId, 1);
    const foreignToken = (await foreign.devotee.get(`/v1/bookings/${foreign.ref}/pass`).expect(200)).body
      .token as string;
    const cancelled = await book(t.slotId, 1);
    const cancelledToken = (await cancelled.devotee.get(`/v1/bookings/${cancelled.ref}/pass`).expect(200))
      .body.token as string;
    await cancelled.devotee
      .post(`/v1/bookings/${cancelled.ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({})
      .expect(200);

    const result = async (code: string) =>
      (await verify(t.gateStaff, t.templeId, code).expect(200)).body as { result: string; booking: unknown };

    expect((await result(tokenA)).result).toBe("TOO_EARLY"); // 23:30 the night before
    setNow(new Date(SLOT_START.getTime() - 10 * MIN));
    expect((await result(tokenA)).result).toBe("VALID");
    expect(await result(foreignToken)).toMatchObject({ result: "WRONG_TEMPLE", booking: null }); // nothing revealed
    expect((await result(cancelledToken)).result).toBe("CANCELLED"); // a valid signature is not enough
    const forged = tokenA.slice(0, 30) + (tokenA[30] === "A" ? "B" : "A") + tokenA.slice(31);
    expect(await result(forged)).toMatchObject({ result: "INVALID", booking: null });
    expect((await result("v4.public.notatoken")).result).toBe("INVALID");
    expect((await result("ABCDEFGHJK")).result).toBe("NOT_FOUND");

    // A pass signed with an unknown key is invalid; one from a retired key still works; a revoked one does not.
    const seed = Buffer.alloc(32, 9);
    const sk = privateKeyFromSeed(seed);
    const claims = Buffer.from(
      JSON.stringify({ bid: a.ref, pax: 1, iat: NOW.toISOString(), exp: "2026-12-07T02:00:00.000Z" }),
    );
    const signedBy = (kid: string) =>
      signV4(sk, claims, Buffer.from(JSON.stringify({ kid })), Buffer.from("mds-pass-v1"));
    expect((await result(signedBy("unknown-kid"))).result).toBe("INVALID");
    const kidRetired = `old-${randomUUID().slice(0, 6)}`;
    const kidRevoked = `bad-${randomUUID().slice(0, 6)}`;
    const pub = rawPublicKey(sk).toString("base64url");
    await sql`insert into signing_keys (kid, public_key, status) values (${kidRetired}, ${pub}, 'RETIRED'), (${kidRevoked}, ${pub}, 'REVOKED')`;
    expect((await result(signedBy(kidRetired))).result).toBe("VALID");
    expect((await result(signedBy(kidRevoked))).result).toBe("INVALID");

    // Gate window closes an hour after the slot ends.
    setNow(new Date(SLOT_START.getTime() + 91 * MIN));
    expect((await result(tokenA)).result).toBe("TOO_LATE");

    await verify(t.gateStaff, t.templeId, tokenA, randomUUID()).expect(400); // not this temple's gate
    const refusals =
      await sql`select result from check_ins where temple_id = ${t.templeId} and result <> 'VALID'`;
    expect(refusals.map((r) => r.result).sort()).toEqual(
      [
        "CANCELLED",
        "INVALID",
        "INVALID",
        "INVALID",
        "INVALID",
        "NOT_FOUND",
        "TOO_EARLY",
        "TOO_LATE",
        "WRONG_TEMPLE",
      ].sort(),
    );
  });

  it("never admits more people than a pass holds, even from several gates at once", async () => {
    setNow(new Date(SLOT_START.getTime() - 5 * MIN));
    const t = await setupTemple();
    setNow(NOW);
    const { devotee, ref } = await book(t.slotId, 4);
    const token = (await devotee.get(`/v1/bookings/${ref}/pass`).expect(200)).body.token as string;
    setNow(new Date(SLOT_START.getTime() - 5 * MIN));
    const second = await t.invite("gate_staff");

    const attempts = await Promise.all(
      Array.from({ length: 20 }, (_, i) => admit(i % 2 ? second : t.gateStaff, t.templeId, token, 4)),
    );
    const admitted = attempts.filter((r) => r.status === 200 && r.body.result === "VALID");
    expect(admitted).toHaveLength(1);
    expect(attempts.every((r) => r.status === 200)).toBe(true);
    expect(attempts.filter((r) => r.body.result === "ALREADY_USED")).toHaveLength(19);
    const [b] = await sql`select admitted, pax from bookings where ref = ${ref}`;
    expect(b).toMatchObject({ admitted: 4, pax: 4 });

    // The database enforces both limits independently of the application.
    await expect(sql`update bookings set admitted = 5 where ref = ${ref}`).rejects.toMatchObject({
      code: "23514",
    });
    await expect(sql`update bookings set admitted = 3 where ref = ${ref}`).rejects.toMatchObject({
      code: "23514",
    });
  });

  it("marks unattended bookings as no-shows after the gate window closes", async () => {
    setNow(NOW);
    const t = await setupTemple();
    const missed = await book(t.slotId, 2);
    const partial = await book(t.slotId, 2);
    const partialToken = (await partial.devotee.get(`/v1/bookings/${partial.ref}/pass`).expect(200)).body
      .token as string;
    setNow(new Date(SLOT_START.getTime()));
    await admit(t.gateStaff, t.templeId, partialToken, 1).expect(200);

    setNow(new Date(SLOT_START.getTime() + 30 * MIN + 61 * MIN));
    expect(await h.app.get(BookingService).markNoShows()).toBeGreaterThanOrEqual(1);
    expect((await missed.devotee.get(`/v1/bookings/${missed.ref}`).expect(200)).body.status).toBe("NO_SHOW");
    expect((await partial.devotee.get(`/v1/bookings/${partial.ref}`).expect(200)).body.status).toBe(
      "CONFIRMED",
    );
    await missed.devotee.get(`/v1/bookings/${missed.ref}/pass`).expect(409);
    expect((await verify(t.gateStaff, t.templeId, missed.ref).expect(200)).body.result).toBe("NO_SHOW");
  });

  it("restricts scanning to gate roles and answers fast", async () => {
    setNow(NOW);
    const t = await setupTemple();
    const { devotee, ref } = await book(t.slotId, 1);
    const token = (await devotee.get(`/v1/bookings/${ref}/pass`).expect(200)).body.token as string;
    setNow(new Date(SLOT_START.getTime() - 5 * MIN));

    await verify(await t.invite("viewer"), t.templeId, token).expect(403);
    await verify(await t.invite("content_editor"), t.templeId, token).expect(403);
    await verify(devotee, t.templeId, token).expect(403);
    const gates = await t.gateStaff.get(`/v1/temples/${t.templeId}/gates`).expect(200);
    expect(gates.body.items).toEqual([{ id: t.gateId, name: "Main gate", accessible: true }]);
    await t.gateStaff
      .post(`/v1/temples/${t.templeId}/check-ins`)
      .set("origin", ORIGIN)
      .send({ code: token, admit: 1 })
      .expect(400); // no key

    // Scan validation latency (acceptance: p95 < 400 ms locally).
    const times: number[] = [];
    for (let i = 0; i < 60; i++) {
      const t0 = performance.now();
      await verify(t.gateStaff, t.templeId, token).expect(200);
      times.push(performance.now() - t0);
    }
    times.sort((x, y) => x - y);
    const p95 = times[Math.floor(times.length * 0.95)]!;
    console.warn(`verify p50 ${times[30]!.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`);
    expect(p95).toBeLessThan(400);
  });

  it("gives gate staff an offline pack: verification keys and the day's bookings without names", async () => {
    setNow(NOW);
    const t = await setupTemple();
    const { devotee, ref } = await book(t.slotId, 3);
    const token = (await devotee.get(`/v1/bookings/${ref}/pass`).expect(200)).body.token as string;

    const res = await t.gateStaff
      .get(`/v1/temples/${t.templeId}/check-ins/offline-pack?date=2026-12-07`)
      .expect(200);
    const pack = OfflinePack.parse(res.body);
    expect(pack.date).toBe("2026-12-07");
    expect(pack.bookings).toEqual([
      expect.objectContaining({
        ref,
        status: "CONFIRMED",
        pax: 3,
        admitted: 0,
        localStart: "06:00",
        demo: true,
      }),
    ]);
    expect(JSON.stringify(pack)).not.toContain("Pilgrim"); // no names leave the server
    // One of the keys verifies the pass, with the application's implicit assertion.
    const verified = pack.keys.some((k) => {
      try {
        verifyV4(
          publicKeyFromRaw(Buffer.from(k.publicKey, "base64url")),
          token,
          Buffer.from(PASS_IMPLICIT_ASSERTION),
        );
        return true;
      } catch {
        return false;
      }
    });
    expect(verified).toBe(true);

    // Today and tomorrow (IST) only; other roles and devotees cannot download it.
    await t.gateStaff.get(`/v1/temples/${t.templeId}/check-ins/offline-pack?date=2026-12-20`).expect(400);
    await (await t.invite("viewer")).get(`/v1/temples/${t.templeId}/check-ins/offline-pack`).expect(403);
    await devotee.get(`/v1/temples/${t.templeId}/check-ins/offline-pack`).expect(403);
    const audit =
      await sql`select count(*)::int as n from audit_log where temple_id = ${t.templeId} and action = 'checkin.offline_pack_downloaded'`;
    expect(audit[0]!.n).toBe(1);
  });
});
