import { randomUUID } from "node:crypto";
import { Booking, Hold } from "@mds/contracts";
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
import { HoldSweeper } from "./application/hold-sweeper.js";

// 23:30 IST on Sunday 6 Dec 2026.
const NOW = new Date("2026-12-06T18:00:00Z");
const MIN = 60_000;
const key = () => randomUUID();
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ displayName: `Devotee ${i + 1}`, ageBand: "ADULT" }));

describe("booking", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let clock: Clock;
  const setNow = (d: Date) => vi.spyOn(clock, "now").mockReturnValue(d);

  beforeAll(async () => {
    h = await startHarness({ HOLD_TTL_SECONDS: "600" });
    sql = postgres(DATABASE_URL, { max: 4 });
    platform = await signInPlatformAdmin(h);
    clock = h.app.get(Clock);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  /** Published DEMO temple with one active darshan type: daily 06:00–08:00, 30-minute slots. */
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
    const slotRows =
      await sql`select id, starts_at from slots where darshan_type_id = ${type.body.id} order by starts_at`;
    return {
      templeId,
      admin,
      typeId: type.body.id as string,
      slots: slotRows as unknown as { id: string; starts_at: Date }[],
    };
  }
  const inventory = async (slotId: string) =>
    (await sql`select capacity, held, booked from slot_inventory where slot_id = ${slotId}`)[0] as {
      capacity: number;
      held: number;
      booked: number;
    };
  const hold = (agent: Agent, slotId: string, pax: number, k = key()) =>
    agent.post("/v1/holds").set("origin", ORIGIN).set("idempotency-key", k).send({ slotId, pax });
  const confirm = (agent: Agent, holdId: string, pax: number, k = key()) =>
    agent
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", k)
      .send({ holdId, attendees: people(pax) });

  it("drains a blocked confirmation, ends live streams and replays safely on another API instance", async () => {
    setNow(NOW);
    const { templeId, slots } = await setupTemple();
    const slot = slots[0]!;
    const email = uniqueEmail("restart");
    const old = await startHarness();
    let closing: Promise<void> | undefined;
    const ac = new AbortController();
    try {
      vi.spyOn(old.app.get(Clock), "now").mockReturnValue(NOW);
      await old.app.listen(0, "127.0.0.1");
      const base = await old.app.getUrl();
      const agent = await signIn(old, email);
      const id = Hold.parse((await hold(agent, slot.id, 2).expect(201)).body).id;
      const k = key();
      const [temple] = await sql<{ slug: string }[]>`select slug from temples where id=${templeId}`;
      const live = await fetch(base + "/v1/catalog/temples/" + temple!.slug + "/live", { signal: ac.signal });
      expect(live.status).toBe(200);
      const stream = live.text();
      let confirmation!: Promise<Booking>;
      await sql.begin(async (tx) => {
        const [lock] = await tx`select pg_backend_pid() as pid from booking_holds where id=${id} for update`;
        confirmation = confirm(agent, id, 2, k).then((res) => Booking.parse(res.body));
        await vi.waitFor(
          async () => {
            const [row] =
              await tx`select exists(select 1 from pg_stat_activity where ${lock!.pid}::int=any(pg_blocking_pids(pid))) as blocked`;
            expect(row!.blocked).toBe(true);
          },
          { timeout: 5000 },
        );
        closing = old.close();
        await vi.waitFor(async () => {
          const ready = await fetch(base + "/v1/health/ready");
          expect(ready.status).toBe(503);
          expect(ready.headers.get("retry-after")).toBe("3");
        });
        await hold(agent, slot.id, 1).expect(503);
        expect(await stream).toContain("retry:");
      });
      const committed = await confirmation;
      await closing;
      const replacement = await signIn(h, email);
      const replay = await confirm(replacement, id, 2, k).expect(201);
      expect(replay.headers["idempotent-replayed"]).toBe("true");
      expect(replay.body.ref).toBe(committed.ref);
      expect(await inventory(slot.id)).toMatchObject({ held: 0, booked: 2 });
    } finally {
      ac.abort();
      await (closing ?? old.close());
    }
  });

  it("holds, confirms, emails and cancels a booking, idempotently", async () => {
    setNow(NOW);
    const { templeId, admin, slots } = await setupTemple();
    const email = uniqueEmail("devotee");
    const devotee = await signIn(h, email);
    const slot = slots[0]!;

    await devotee.post("/v1/holds").set("origin", ORIGIN).send({ slotId: slot.id, pax: 2 }).expect(400); // no key
    const k = key();
    const first = await hold(devotee, slot.id, 2, k).expect(201);
    const held = Hold.parse(first.body);
    expect(held).toMatchObject({ status: "ACTIVE", pax: 2, expiresInSeconds: 600 });
    expect(held.slot).toMatchObject({
      localDate: "2026-12-07",
      localStart: "06:00",
      temple: { bookingMode: "DEMO" },
    });
    expect(await inventory(slot.id)).toMatchObject({ held: 2, booked: 0 });

    // Retrying with the same key replays; reusing it for another request is refused.
    const replay = await hold(devotee, slot.id, 2, k).expect(201);
    expect(replay.headers["idempotent-replayed"]).toBe("true");
    expect(replay.body.id).toBe(held.id);
    expect(await inventory(slot.id)).toMatchObject({ held: 2 });
    expect((await hold(devotee, slot.id, 3, k).expect(422)).body.code).toBe("IDEMPOTENCY_KEY_REUSED");

    // Attendee count must match the hold.
    expect((await confirm(devotee, held.id, 1).expect(400)).body.code).toBe("VALIDATION_FAILED");

    const ck = key();
    const booked = Booking.parse((await confirm(devotee, held.id, 2, ck).expect(201)).body);
    expect(booked.ref).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
    expect(booked).toMatchObject({
      status: "CONFIRMED",
      pax: 2,
      cancellable: true,
      cancelBefore: "2026-12-06T22:30:00.000Z",
    });
    expect(await inventory(slot.id)).toMatchObject({ held: 0, booked: 2 });
    expect((await confirm(devotee, held.id, 2, ck).expect(201)).body.ref).toBe(booked.ref); // replay
    expect((await confirm(devotee, held.id, 2).expect(409)).body.title).toBe("Already booked");

    // Owner sees it; nobody else does.
    const mine = await devotee.get("/v1/me/bookings").expect(200);
    expect(mine.body.items.map((b: { ref: string }) => b.ref)).toEqual([booked.ref]);
    expect(
      (await devotee.get(`/v1/bookings/${booked.ref.toLowerCase()}`).expect(200)).body.attendees,
    ).toHaveLength(2);
    const stranger = await signIn(h, uniqueEmail("stranger"));
    await stranger.get(`/v1/bookings/${booked.ref}`).expect(404);
    await stranger
      .post(`/v1/bookings/${booked.ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({})
      .expect(404);

    // Confirmation email via the outbox, clearly marked as a demo.
    await h.dispatcher.runOnce();
    const mail = h.mailbox.latestTo(email)!;
    expect(mail.subject).toBe(`[Demo] Booking confirmed: General Darshan, Test Temple (${booked.ref})`);
    expect(mail.text).toContain("DEMONSTRATION booking for a fictional temple");
    expect(mail.text).toContain(`/bookings/${booked.ref}`);
    const [evt] =
      await sql`select payload from outbox where aggregate_id = (select id::text from bookings where ref = ${booked.ref}) and event_type = 'booking.confirmed'`;
    expect(evt!.payload).not.toHaveProperty("email"); // personal data redacted after delivery

    // Temple staff see it with attendee names; the audit log does not hold names.
    const list = await admin.get(`/v1/temples/${templeId}/bookings?date=2026-12-07`).expect(200);
    expect(list.body).toMatchObject({
      totals: { bookings: 1, confirmedPax: 2 },
      items: [{ ref: booked.ref, localStart: "06:00", pax: 2 }],
    });
    const [audit] =
      await sql`select after from audit_log where action = 'booking.confirmed' and temple_id = ${templeId}`;
    expect(JSON.stringify(audit!.after)).not.toContain("Devotee 1");

    // Cancel, idempotently; places return to the slot.
    const cancelKey = key();
    const cancelled = await devotee
      .post(`/v1/bookings/${booked.ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", cancelKey)
      .send({ reason: "Plans changed" })
      .expect(200);
    expect(cancelled.body).toMatchObject({
      status: "CANCELLED_BY_USER",
      cancellable: false,
      cancelReason: "Plans changed",
    });
    await devotee
      .post(`/v1/bookings/${booked.ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", cancelKey)
      .send({ reason: "Plans changed" })
      .expect(200);
    await devotee
      .post(`/v1/bookings/${booked.ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({})
      .expect(409);
    expect(await inventory(slot.id)).toMatchObject({ held: 0, booked: 0 });
    await h.dispatcher.runOnce();
    expect(h.mailbox.latestTo(email)!.subject).toMatch(/^\[Demo\] Booking cancelled/);
  });

  it("enforces group size, expiry, one hold per darshan type, daily limit and cancellation cut-off", async () => {
    setNow(NOW);
    const { slots } = await setupTemple();
    const devotee = await signIn(h, uniqueEmail("rules"));

    expect((await hold(devotee, slots[0]!.id, 5).expect(422)).body.code).toBe("GROUP_TOO_LARGE");

    // A new hold for the same darshan type replaces the previous one.
    const a = (await hold(devotee, slots[0]!.id, 2).expect(201)).body;
    const b = (await hold(devotee, slots[1]!.id, 3).expect(201)).body;
    expect(await inventory(slots[0]!.id)).toMatchObject({ held: 0 });
    expect(await inventory(slots[1]!.id)).toMatchObject({ held: 3 });
    expect((await devotee.get(`/v1/holds/${a.id}`).expect(200)).body.status).toBe("RELEASED");

    // Expiry: confirmation after 10 minutes fails; the sweeper returns the places.
    setNow(new Date(NOW.getTime() + 11 * MIN));
    expect((await confirm(devotee, b.id, 3).expect(410)).body.code).toBe("HOLD_EXPIRED");
    expect((await devotee.get(`/v1/holds/${b.id}`).expect(200)).body).toMatchObject({
      status: "EXPIRED",
      expiresInSeconds: 0,
    });
    await h.app.get(HoldSweeper).runOnce();
    expect(await inventory(slots[1]!.id)).toMatchObject({ held: 0 });

    // Release is explicit too, and harmless to repeat.
    const c = (await hold(devotee, slots[2]!.id, 1).expect(201)).body;
    await devotee.delete(`/v1/holds/${c.id}`).set("origin", ORIGIN).expect(204);
    await devotee.delete(`/v1/holds/${c.id}`).set("origin", ORIGIN).expect(204);
    expect(await inventory(slots[2]!.id)).toMatchObject({ held: 0 });

    // At most two confirmed bookings per temple per day.
    for (const s of [slots[0]!, slots[1]!]) {
      const hh = (await hold(devotee, s.id, 1).expect(201)).body;
      await confirm(devotee, hh.id, 1).expect(201);
    }
    expect((await hold(devotee, slots[2]!.id, 1).expect(409)).body.code).toBe("BOOKING_LIMIT_REACHED");
    // ...but another date is fine.
    const nextDay = slots.find(
      (s) => s.starts_at.getTime() > slots[0]!.starts_at.getTime() + 20 * 3_600_000,
    )!;
    await hold(devotee, nextDay.id, 1).expect(201);

    // Cancellation closes 120 minutes before the slot.
    const ref = (await devotee.get("/v1/me/bookings").expect(200)).body.items[0].ref as string;
    setNow(new Date(slots[0]!.starts_at.getTime() - 119 * MIN));
    const late = await devotee
      .post(`/v1/bookings/${ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({})
      .expect(409);
    expect(late.body.code).toBe("CANCELLATION_CUTOFF_PASSED");
    expect((await devotee.get(`/v1/bookings/${ref}`).expect(200)).body.cancellable).toBe(false);

    // Started slots cannot be held.
    setNow(new Date(slots[0]!.starts_at.getTime() + MIN));
    expect((await hold(devotee, slots[0]!.id, 1).expect(409)).body.code).toBe("SLOT_NOT_OPEN");

    // Past bookings move to the "past" list once the slot ends.
    setNow(new Date(slots[1]!.starts_at.getTime() + 31 * MIN));
    const past = await devotee.get("/v1/me/bookings?when=past").expect(200);
    expect(past.body.items).toHaveLength(2);
  });

  it("never sells more places than a slot has, under concurrent load", async () => {
    setNow(NOW);
    const { slots } = await setupTemple(10);
    const slot = slots[0]!;
    const devotees = await Promise.all(
      Array.from({ length: 40 }, (_, i) => signIn(h, uniqueEmail(`rush${i}`))),
    );

    const results = await Promise.all(devotees.map((d) => hold(d, slot.id, 1)));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(statuses.filter((s) => s === 409)).toHaveLength(30);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.code === "SLOT_FULL")).toBe(true);
    expect(await inventory(slot.id)).toMatchObject({ capacity: 10, held: 10, booked: 0 });

    // Confirm all winners concurrently: booked never exceeds capacity.
    const winners = results.map((r, i) => ({ r, d: devotees[i]! })).filter((x) => x.r.status === 201);
    const confirmed = await Promise.all(winners.map(({ r, d }) => confirm(d, r.body.id, 1)));
    expect(confirmed.every((c) => c.status === 201)).toBe(true);
    expect(await inventory(slot.id)).toMatchObject({ held: 0, booked: 10 });

    // The same request retried 20 times at once creates exactly one hold.
    const k = key();
    const solo = devotees[30]!;
    const burst = await Promise.all(Array.from({ length: 20 }, () => hold(solo, slots[1]!.id, 2, k)));
    expect(new Set(burst.map((r) => r.body.id)).size).toBe(1);
    expect(burst.filter((r) => r.headers["idempotent-replayed"] === "true")).toHaveLength(19);
    expect(await inventory(slots[1]!.id)).toMatchObject({ held: 2 });

    // The database refuses overbooking even outside the application.
    await expect(
      sql`update slot_inventory set booked = booked + 1 where slot_id = ${slot.id}`,
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("protects booking data in the database and in the console", async () => {
    setNow(NOW);
    const { templeId, admin, slots } = await setupTemple();
    const devotee = await signIn(h, uniqueEmail("db"));
    const hh = (await hold(devotee, slots[0]!.id, 2).expect(201)).body;
    const ref = (await confirm(devotee, hh.id, 2).expect(201)).body.ref as string;

    // Attendees must always match pax (deferred constraint trigger).
    const [b] = await sql`select id from bookings where ref = ${ref}`;
    await expect(
      sql`delete from booking_attendees where booking_id = ${b!.id} and position = 1`,
    ).rejects.toMatchObject({ code: "23514" });

    // Bookings list needs bookings.read: content editors and viewers are refused.
    const inviteAs = async (role: string) => {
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
    await (await inviteAs("viewer")).get(`/v1/temples/${templeId}/bookings?date=2026-12-07`).expect(403);
    const gate = await inviteAs("gate_staff");
    expect(
      (
        await gate
          .get(`/v1/temples/${templeId}/bookings?date=2026-12-07&ref=${ref.toLowerCase()}`)
          .expect(200)
      ).body.items,
    ).toHaveLength(1);
    // Booking endpoints need sign-in.
    const { default: request } = await import("supertest");
    await request(h.app.getHttpServer())
      .post("/v1/holds")
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({ slotId: slots[0]!.id, pax: 1 })
      .expect(401);
  });
});
