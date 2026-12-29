import { DeliveryDeferred } from "../../infra/delivery-deferred.js";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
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
import { BookingService } from "../booking/index.js";
import { CapturePushSender, PUSH_SENDER } from "./index.js";

// 23:30 IST on Sunday 6 Dec 2026; the first slot is 06:00 IST on Monday.
const NOW = new Date("2026-12-06T18:00:00Z");
const token = () => `ExponentPushToken[${randomUUID().replace(/-/g, "").slice(0, 22)}]`;

describe("push notifications (R2)", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let push: CapturePushSender;

  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 2 });
    platform = await signInPlatformAdmin(h);
    push = h.app.get(PUSH_SENDER) as CapturePushSender;
    expect(push).toBeInstanceOf(CapturePushSender);
  });
  beforeEach(() => vi.spyOn(h.app.get(Clock), "now").mockReturnValue(NOW));
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  /** Published DEMO temple with daily 06:00–08:00 slots; returns the first slot. */
  async function demoSlot(): Promise<string> {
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
        capacity: 10,
        validFrom: "2026-01-01",
      })
      .expect(201);
    await admin
      .post(`${base}/${type.body.id}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(200);
    const [slot] =
      await sql`select id from slots where darshan_type_id = ${type.body.id} order by starts_at limit 1`;
    return (slot as { id: string }).id;
  }

  async function book(agent: Agent, slotId: string): Promise<string> {
    const hold = await agent
      .post("/v1/holds")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ slotId, pax: 1 })
      .expect(201);
    const b = await agent
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ holdId: hold.body.id, attendees: [{ displayName: "Devotee", ageBand: "ADULT" }] })
      .expect(201);
    return b.body.ref as string;
  }

  const sentTo = (t: string) => push.sent.filter((m) => m.to === t);

  it("registers phones, validates tokens and needs sign-in", async () => {
    const email = uniqueEmail("push");
    const me = await signIn(h, email);
    const t = token();
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: "nope", platform: "android" })
      .expect(400);
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: t, platform: "windows" })
      .expect(400);
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: t, platform: "android" })
      .expect(204);
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: t, platform: "android", locale: "ta" })
      .expect(204); // idempotent; language updated
    const rows = await sql`select locale from push_devices where token = ${t}`;
    expect(rows).toEqual([{ locale: "ta" }]);

    // The same phone signed in to another account moves there.
    const other = await signIn(h, uniqueEmail("push-other"));
    await other
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: t, platform: "android" })
      .expect(204);
    const owners = await sql`
      select u.email from push_devices d join users u on u.id = d.user_id where d.token = ${t}`;
    expect(owners).toHaveLength(1);
    expect(owners[0]!.email).not.toBe(email);

    await other.post("/v1/me/push-devices/unregister").set("origin", ORIGIN).send({ token: t }).expect(204);
    expect(await sql`select 1 from push_devices where token = ${t}`).toHaveLength(0);
  });

  it("notifies the phone on booking, cancellation and the reminder, in the phone's language", async () => {
    const slotId = await demoSlot();
    const me = await signIn(h, uniqueEmail("push-book"));
    const en = token();
    const ta = token();
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: en, platform: "android" })
      .expect(204);
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: ta, platform: "ios", locale: "ta" })
      .expect(204);

    const ref = await book(me, slotId);
    await h.dispatcher.runOnce();
    expect(sentTo(en).at(-1)).toMatchObject({
      title: "[Demo] Booking confirmed",
      data: { kind: "BOOKING_CONFIRMED", path: `/bookings/${ref}` },
    });
    expect(sentTo(en).at(-1)!.body).toContain("06:00 IST");
    expect(sentTo(ta).at(-1)!.title).toBe("[மாதிரி] முன்பதிவு உறுதியானது");

    // Reminder: once per booking, for a booking made well before the slot.
    const bookings = h.app.get(BookingService);
    await sql`update bookings set created_at = ${new Date(NOW.getTime() - 86_400_000)} where ref = ${ref}`;
    expect(await bookings.queueReminders()).toBeGreaterThanOrEqual(1);
    expect(await bookings.queueReminders()).toBe(0);
    await h.dispatcher.runOnce();
    expect(sentTo(en).at(-1)).toMatchObject({
      title: "[Demo] Your darshan is coming up",
      data: { kind: "BOOKING_REMINDER" },
    });

    await me
      .post(`/v1/bookings/${ref}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({})
      .expect(200);
    await h.dispatcher.runOnce();
    expect(sentTo(en).at(-1)!.data.kind).toBe("BOOKING_CANCELLED");
  });

  it("forgets phones Expo reports as gone, and never lets a push failure resend email", async () => {
    const slotId = await demoSlot();
    const me = await signIn(h, uniqueEmail("push-gone"));
    const t = token();
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: t, platform: "android" })
      .expect(204);
    vi.spyOn(push, "send").mockResolvedValueOnce([
      { ok: false, deviceGone: true, error: "DeviceNotRegistered" },
    ]);
    await book(me, slotId);
    await h.dispatcher.runOnce();
    expect(await sql`select 1 from push_devices where token = ${t}`).toHaveLength(0);

    // A push outage: the event is still dispatched (email sent once), not retried.
    const t2 = token();
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: t2, platform: "android" })
      .expect(204);
    vi.spyOn(push, "send").mockRejectedValueOnce(new Error("Expo down"));
    const ref = await book(me, await demoSlot());
    await h.dispatcher.runOnce();
    const [row] = await sql`
      select dispatched_at, attempts from outbox where event_type = 'booking.confirmed'
       and payload->>'ref' = ${ref}`;
    expect(row).toMatchObject({ attempts: 1 });
    expect((row as { dispatched_at: Date | null }).dispatched_at).not.toBeNull();
  });

  it("retries a rate-limited push without resending the confirmation email", async () => {
    const me = await signIn(h, uniqueEmail("rate-limit"));
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: token(), platform: "android" })
      .expect(204);
    const send = vi.spyOn(push, "send").mockRejectedValueOnce(new DeliveryDeferred(60000));
    const ref = await book(me, await demoSlot());
    await h.dispatcher.runOnce();
    const [blocked] =
      await sql`select dispatched_at, available_at > now()+interval '40 seconds' as delayed from outbox where event_type='booking.confirmed' and payload->>'ref'=${ref}`;
    expect(blocked).toMatchObject({ dispatched_at: null, delayed: true });
    const before = h.mailbox.sent.length;
    await sql`update outbox set available_at=now() where event_type='booking.confirmed' and payload->>'ref'=${ref}`;
    await h.dispatcher.runOnce();
    expect(send).toHaveBeenCalledTimes(2);
    expect(h.mailbox.sent.length).toBe(before);
    expect(
      await sql`select id from outbox where event_type='booking.confirmed' and payload->>'ref'=${ref} and dispatched_at is not null`,
    ).toHaveLength(1);
  });
  it("lists phones in the data export and forgets them when the account is deleted", async () => {
    const me = await signIn(h, uniqueEmail("push-del"));
    const t = token();
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token: t, platform: "android", locale: "hi" })
      .expect(204);
    const exp = await me.get("/v1/me/export").expect(200);
    expect(exp.body.notificationDevices).toEqual([
      { platform: "android", language: "hi", registeredAt: expect.any(String) },
    ]);
    expect(JSON.stringify(exp.body)).not.toContain(t);
    await me.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
    expect(await sql`select 1 from push_devices where token = ${t}`).toHaveLength(0);
  });
});
