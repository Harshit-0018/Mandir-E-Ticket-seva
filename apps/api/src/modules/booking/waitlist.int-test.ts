import { randomUUID } from "node:crypto";
import { AccountExport, WaitlistEntry, WaitlistList } from "@mds/contracts";
import postgres from "postgres";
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
import { HoldSweeper } from "./application/hold-sweeper.js";

// 23:30 IST on Sunday 6 Dec 2026; slots start 06:00 IST the next morning.
const NOW = new Date("2026-12-06T18:00:00Z");
const MIN = 60_000;
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ displayName: `Devotee ${i + 1}`, ageBand: "ADULT" }));

describe("waitlist", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let clock: Clock;
  let sweeper: HoldSweeper;
  const setNow = (d: Date) => vi.spyOn(clock, "now").mockReturnValue(d);

  beforeAll(async () => {
    h = await startHarness({ HOLD_TTL_SECONDS: "600", WAITLIST_OFFER_SECONDS: "1800" });
    sql = postgres(DATABASE_URL, { max: 4 });
    platform = await signInPlatformAdmin(h);
    clock = h.app.get(Clock);
    sweeper = h.app.get(HoldSweeper);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  /** Published DEMO temple: daily 06:00–08:00, 30-minute slots of `capacity` places. */
  async function setupTemple(capacity: number) {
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
    const rows = await sql`select id from slots where darshan_type_id = ${type.body.id} order by starts_at`;
    return { templeId, slots: (rows as unknown as { id: string }[]).map((r) => r.id) };
  }
  const inventory = async (slotId: string) =>
    (await sql`select held, booked from slot_inventory where slot_id = ${slotId}`)[0] as {
      held: number;
      booked: number;
    };
  async function book(agent: Agent, slotId: string, pax: number) {
    const hold = await agent
      .post("/v1/holds")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ slotId, pax })
      .expect(201);
    const b = await agent
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ holdId: hold.body.id, attendees: people(pax) })
      .expect(201);
    return b.body.ref as string;
  }
  const join = (agent: Agent, slotId: string, pax: number) =>
    agent.post("/v1/waitlist").set("origin", ORIGIN).send({ slotId, pax });
  const mine = async (agent: Agent) =>
    WaitlistList.parse((await agent.get("/v1/me/waitlist").expect(200)).body).items;
  const cancel = (agent: Agent, ref: string) =>
    agent
      .post(`/v1/bookings/${ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({})
      .expect(200);

  it("queues devotees for a full slot and offers freed places in order, through a hold and an email", async () => {
    setNow(NOW);
    const { slots } = await setupTemple(2);
    const [slot, open] = slots as [string, string];
    const owner = await signIn(h, uniqueEmail("owner"));
    const bEmail = uniqueEmail("waiter-b");
    const b = await signIn(h, bEmail);
    const c = await signIn(h, uniqueEmail("waiter-c"));

    // A slot with places is booked directly, not waited for.
    expect((await join(b, open, 1).expect(409)).body.code).toBe("SLOT_HAS_PLACES");

    const ref = await book(owner, slot, 2);
    const first = WaitlistEntry.parse((await join(b, slot, 2).expect(201)).body);
    expect(first).toMatchObject({ status: "WAITING", position: 1, offer: null, pax: 2 });
    expect((await join(b, slot, 2).expect(201)).body.id).toBe(first.id); // idempotent
    expect(WaitlistEntry.parse((await join(c, slot, 1).expect(201)).body).position).toBe(2);

    // Nothing is free: a pass offers nothing.
    await sweeper.runOnce();
    expect((await mine(b))[0]!.status).toBe("WAITING");

    // The owner cancels; the first in line gets both places held for 30 minutes.
    await cancel(owner, ref);
    await sweeper.runOnce();
    const [offered] = await mine(b);
    expect(offered).toMatchObject({ status: "OFFERED", position: null });
    expect(offered!.offer!.expiresInSeconds).toBe(1800);
    expect(await inventory(slot)).toEqual({ held: 2, booked: 0 });
    // C (1 person) cannot jump in: no place is left. C is now first in line.
    expect((await mine(c))[0]).toMatchObject({ status: "WAITING", position: 1 });

    await h.dispatcher.runOnce();
    const mail = h.mailbox.latestTo(bEmail)!;
    expect(mail.subject).toMatch(/^\[Demo\] Places are held for you: General Darshan/);
    expect(mail.text).toContain(`/book?slot=${slot}&hold=${offered!.offer!.holdId}`);
    expect(mail.text).toContain("IST");

    // The offer is an ordinary hold: B finishes the booking with it.
    const hold = await b.get(`/v1/holds/${offered!.offer!.holdId}`).expect(200);
    expect(hold.body).toMatchObject({ status: "ACTIVE", pax: 2 });
    await b
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ holdId: offered!.offer!.holdId, attendees: people(2) })
      .expect(201);
    expect((await mine(b))[0]!.status).toBe("BOOKED");
    await sweeper.runOnce();
    const [row] = await sql`select status, closed_at from waitlist_entries where id = ${first.id}`;
    expect(row).toMatchObject({ status: "BOOKED" });
    expect(row!.closed_at).not.toBeNull();
    expect(await inventory(slot)).toEqual({ held: 0, booked: 2 });

    // Others cannot see or leave someone else's entry.
    await c.post(`/v1/waitlist/${first.id}/leave`).set("origin", ORIGIN).expect(404);
  });

  it("expires unused offers and passes the places on; lets a smaller group use what a larger one cannot", async () => {
    setNow(NOW);
    const { slots } = await setupTemple(2);
    const slot = slots[0]!;
    const owner = await signIn(h, uniqueEmail("owner2"));
    const big = await signIn(h, uniqueEmail("big"));
    const small = await signIn(h, uniqueEmail("small"));
    const later = await signIn(h, uniqueEmail("later"));

    const ref1 = await book(owner, slot, 1);
    await book(await signIn(h, uniqueEmail("owner2b")), slot, 1);
    await join(big, slot, 2).expect(201);
    await join(small, slot, 1).expect(201);
    await join(later, slot, 1).expect(201);

    // One place frees up: the group of two waits, the next single person is offered it.
    await cancel(owner, ref1);
    await sweeper.runOnce();
    expect((await mine(big))[0]).toMatchObject({ status: "WAITING", position: 1 });
    expect((await mine(small))[0]!.status).toBe("OFFERED");
    expect((await mine(later))[0]!.status).toBe("WAITING");

    // The offer lapses unused: it expires and the place goes to the next person who fits.
    setNow(new Date(NOW.getTime() + 31 * MIN));
    await sweeper.runOnce();
    expect((await mine(small))[0]!.status).toBe("EXPIRED");
    expect((await mine(later))[0]!.status).toBe("OFFERED");
    expect(await inventory(slot)).toEqual({ held: 1, booked: 1 });

    // Leaving with an offer releases the place at once.
    const [offer] = await mine(later);
    const left = await later.post(`/v1/waitlist/${offer!.id}/leave`).set("origin", ORIGIN).expect(200);
    expect(left.body.status).toBe("CANCELLED");
    expect(await inventory(slot)).toEqual({ held: 0, booked: 1 });
  });

  it("limits open entries, stops offering close to the start, and closes entries when an account is deleted", async () => {
    setNow(NOW);
    const slots = (await setupTemple(1)).slots.slice(0, 4); // 06:00–07:30 on 7 Dec
    for (const s of slots) await book(await signIn(h, uniqueEmail("filler")), s, 1);
    const devotee = await signIn(h, uniqueEmail("limit"));
    for (const s of slots.slice(0, 3)) await join(devotee, s, 1).expect(201);
    expect((await join(devotee, slots[3]!, 1).expect(409)).body.code).toBe("WAITLIST_LIMIT_REACHED");

    // The export lists the entries; deleting the account closes them.
    const exp = AccountExport.parse((await devotee.get("/v1/me/export").expect(200)).body);
    expect(exp.waitlist).toHaveLength(3);
    expect(exp.waitlist[0]).toMatchObject({ status: "WAITING", darshanType: "General Darshan", pax: 1 });
    await devotee.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
    const open = await sql`select count(*)::int as n from waitlist_entries w join users u on u.id = w.user_id
                            where u.deleted_at is not null and w.status in ('WAITING','OFFERED')`;
    expect(open[0]!.n).toBe(0);

    // 15 minutes before the first slot, waiting for it is no longer possible and old entries expire.
    const waiter = await signIn(h, uniqueEmail("late"));
    await join(waiter, slots[1]!, 1).expect(201);
    setNow(new Date("2026-12-07T00:15:00Z")); // 05:45 IST: first slot starts in 15 minutes
    expect((await join(waiter, slots[0]!, 1).expect(409)).body.code).toBe("SLOT_NOT_OPEN");
    setNow(new Date("2026-12-07T00:45:00Z")); // 06:15 IST: the 06:30 slot starts in 15 minutes
    await sweeper.runOnce();
    expect((await mine(waiter))[0]!.status).toBe("EXPIRED");
  });

  it("keeps waitlist invariants in the database", async () => {
    const [{ id: userId }] = (await sql`select id from users limit 1`) as unknown as [{ id: string }];
    const [slot] =
      (await sql`select s.id, s.temple_id, s.darshan_type_id from slots s limit 1`) as unknown as [
        { id: string; temple_id: string; darshan_type_id: string },
      ];
    const insert = (status: string, extra = sql``) =>
      sql`insert into waitlist_entries (temple_id, darshan_type_id, slot_id, user_id, pax, status, closed_at)
          values (${slot.temple_id}, ${slot.darshan_type_id}, ${slot.id}, ${userId}, 1, ${status},
                  ${status === "WAITING" || status === "OFFERED" ? null : new Date()}) ${extra}`;
    await expect(insert("OFFERED")).rejects.toThrow(/waitlist_entries_offer_ck/); // offer without a hold
    await expect(insert("EXPIRED", sql``)).resolves.toBeDefined();
    await expect(
      sql`insert into waitlist_entries (temple_id, darshan_type_id, slot_id, user_id, pax, status)
          values (${slot.temple_id}, ${slot.darshan_type_id}, ${slot.id}, ${userId}, 1, 'CANCELLED')`,
    ).rejects.toThrow(/waitlist_entries_closed_ck/);
    await insert("WAITING");
    await expect(insert("WAITING")).rejects.toThrow(/waitlist_entries_open_uq/);
  });
});
