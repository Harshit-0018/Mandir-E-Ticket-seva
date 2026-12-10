import { randomBytes, randomUUID } from "node:crypto";
import { PaymentOrder, PaymentResult, ProblemDetails } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
import { signCheckout, signWebhook } from "./domain/signature.js";

/**
 * Paid darshan (ADR-047) through the real API and database. Only Razorpay's REST API is faked: orders and refunds
 * are answered here and recorded so the tests can check what was asked.
 */
const KEYS = {
  RAZORPAY_KEY_ID: "rzp_test_FAKEKEY123",
  RAZORPAY_KEY_SECRET: "fake-key-secret-value",
  RAZORPAY_WEBHOOK_SECRET: "fake-webhook-secret",
};
const calls: { path: string; body: Record<string, unknown> }[] = [];
const realFetch = globalThis.fetch;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("https://api.razorpay.com/v1/")) {
    const path = url.slice("https://api.razorpay.com/v1".length);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push({ path, body });
    const json = (o: unknown) =>
      new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
    if (path === "/orders") {
      return json({
        id: `order_${randomBytes(7).toString("hex")}`,
        amount: body.amount,
        currency: "INR",
        status: "created",
      });
    }
    if (/^\/payments\/[^/]+\/refund$/.test(path)) {
      return json({ id: `rfnd_${randomBytes(7).toString("hex")}`, status: "processed", amount: body.amount });
    }
    return new Response("{}", { status: 404 });
  }
  return realFetch(input, init);
});

const payId = () => `pay_${randomBytes(7).toString("hex")}`;

describe("paid darshan with Razorpay (test mode)", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let admin: Agent;
  let templeId: string;
  let paidSlots: string[];
  let freeSlot: string;

  beforeAll(async () => {
    h = await startHarness(KEYS);
    sql = postgres(DATABASE_URL, { max: 2 });
    const platform = await signInPlatformAdmin(h);
    const t = await createTempleWithAdmin(h, platform); // DEMO temple
    templeId = t.templeId;
    admin = t.admin;
    await sql`update temples set status = 'ACTIVE' where id = ${templeId}`;
    const make = async (code: string, pricePaise: number) => {
      const types = `/v1/temples/${templeId}/darshan-types`;
      const type = await admin
        .post(types)
        .set("origin", ORIGIN)
        .send({
          code,
          nameEn: `${code} darshan`,
          durationMinutes: 30,
          maxGroupSize: 4,
          bookingWindowDays: 7,
          cancellationCutoffMinutes: 60,
          pricePaise,
        })
        .expect(201);
      expect(type.body.pricePaise).toBe(pricePaise);
      await admin
        .post(`${types}/${type.body.id}/templates`)
        .set("origin", ORIGIN)
        .send({
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          startTime: "06:00",
          endTime: "12:00",
          slotMinutes: 30,
          capacity: 20,
          validFrom: "2026-01-01",
        })
        .expect(201);
      await admin
        .post(`${types}/${type.body.id}/status`)
        .set("origin", ORIGIN)
        .send({ status: "ACTIVE" })
        .expect(200);
      const rows = await sql`select id from slots where darshan_type_id = ${type.body.id}
        and starts_at > now() + interval '1 day' order by starts_at`;
      return rows.map((r) => r.id as string);
    };
    paidSlots = await make("special", 30_000); // ₹300 per person
    freeSlot = (await make("general", 0))[0]!;
  });
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  const hold = (agent: Agent, slotId: string, pax = 2) =>
    agent.post("/v1/holds").set("origin", ORIGIN).set("idempotency-key", randomUUID()).send({ slotId, pax });
  const people = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ displayName: `Devotee ${i + 1}`, ageBand: "ADULT" as const }));
  const order = async (agent: Agent, holdId: string, pax = 2) =>
    PaymentOrder.parse(
      (
        await agent
          .post("/v1/payments/orders")
          .set("origin", ORIGIN)
          .send({ holdId, attendees: people(pax) })
          .expect(201)
      ).body,
    );
  const webhook = (event: object, secret = KEYS.RAZORPAY_WEBHOOK_SECRET) => {
    const raw = JSON.stringify(event);
    return request(h.app.getHttpServer())
      .post("/v1/payments/webhook")
      .set("content-type", "application/json")
      .set("x-razorpay-signature", signWebhook(raw, secret))
      .send(raw);
  };
  const captured = (orderId: string, paymentId: string) => ({
    event: "payment.captured",
    payload: { payment: { entity: { id: paymentId, order_id: orderId, amount: 60_000 } } },
  });

  it("shows prices, needs payment for paid holds, and leaves free darshan unchanged", async () => {
    const opts = await request(h.app.getHttpServer()).get("/v1/payments/options").expect(200);
    expect(opts.body).toEqual({ enabled: true, mode: "TEST" });
    const devotee = await signIn(h, uniqueEmail("dev"));
    const paid = await hold(devotee, paidSlots[0]!).expect(201);
    expect(paid.body.amountPaise).toBe(60_000);
    expect(paid.body.slot.darshanType.pricePaise).toBe(30_000);
    const direct = await devotee
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ holdId: paid.body.id, attendees: people(2) })
      .expect(402);
    expect(ProblemDetails.parse(direct.body).code).toBe("PAYMENT_REQUIRED");

    const free = await hold(devotee, freeSlot, 1).expect(201);
    expect(free.body.amountPaise).toBe(0);
    const booked = await devotee
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ holdId: free.body.id, attendees: people(1) })
      .expect(201);
    expect(booked.body.amountPaise).toBe(0);
    await devotee
      .post("/v1/payments/orders")
      .set("origin", ORIGIN)
      .send({ holdId: free.body.id, attendees: people(1) })
      .expect(410);
  });

  it("pays and books exactly once: order → verified signature → booking; repeats and the webhook change nothing", async () => {
    const devotee = await signIn(h, uniqueEmail("payer"));
    const held = await hold(devotee, paidSlots[1]!).expect(201);
    const before = calls.length;
    const o = await order(devotee, held.body.id);
    expect(calls[before]).toMatchObject({ path: "/orders", body: { amount: 60_000, currency: "INR" } });
    expect(o).toMatchObject({ keyId: KEYS.RAZORPAY_KEY_ID, amountPaise: 60_000, mode: "TEST" });
    expect(new Date(o.holdExpiresAt).getTime() - Date.now()).toBeGreaterThan(14 * 60_000); // kept while paying
    // Asking again reuses the same order (no second Razorpay order).
    expect((await order(devotee, held.body.id)).orderId).toBe(o.orderId);
    expect(calls.length).toBe(before + 1);

    const pid = payId();
    const sig = signCheckout(o.orderId, pid, KEYS.RAZORPAY_KEY_SECRET);
    const res = PaymentResult.parse(
      (
        await devotee
          .post("/v1/payments/verify")
          .set("origin", ORIGIN)
          .send({ orderId: o.orderId, paymentId: pid, signature: sig })
          .expect(200)
      ).body,
    );
    expect(res.status).toBe("PAID");
    expect(res.bookingRef).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
    const again = await devotee
      .post("/v1/payments/verify")
      .set("origin", ORIGIN)
      .send({ orderId: o.orderId, paymentId: pid, signature: sig })
      .expect(200);
    expect(again.body.bookingRef).toBe(res.bookingRef);
    await webhook(captured(o.orderId, pid)).expect(200);

    const bookings = await sql`select count(*)::int n from bookings where hold_id = ${held.body.id}`;
    expect(bookings[0]!.n).toBe(1);
    const b = await devotee.get(`/v1/bookings/${res.bookingRef}`).expect(200);
    expect(b.body).toMatchObject({ amountPaise: 60_000, status: "CONFIRMED" });
    const p = await devotee.get(`/v1/bookings/${res.bookingRef}/payment`).expect(200);
    expect(p.body).toMatchObject({ status: "PAID", amountPaise: 60_000, mode: "TEST", paymentId: pid });
    const [row] = await sql`select pending_attendees from payments where provider_order_id = ${o.orderId}`;
    expect(row!.pending_attendees).toBeNull(); // names only kept until the booking exists
  });

  it("refuses forged signatures and other people's orders", async () => {
    const devotee = await signIn(h, uniqueEmail("forger"));
    const held = await hold(devotee, paidSlots[2]!).expect(201);
    const o = await order(devotee, held.body.id);
    const pid = payId();
    const bad = await devotee
      .post("/v1/payments/verify")
      .set("origin", ORIGIN)
      .send({ orderId: o.orderId, paymentId: pid, signature: signCheckout(o.orderId, pid, "wrong-secret") })
      .expect(400);
    expect(ProblemDetails.parse(bad.body).code).toBe("PAYMENT_INVALID");
    const other = await signIn(h, uniqueEmail("other"));
    await other
      .post("/v1/payments/verify")
      .set("origin", ORIGIN)
      .send({
        orderId: o.orderId,
        paymentId: pid,
        signature: signCheckout(o.orderId, pid, KEYS.RAZORPAY_KEY_SECRET),
      })
      .expect(404);
    await webhook(captured(o.orderId, pid), "wrong-webhook-secret").expect(400);
    const [row] = await sql`select status from payments where provider_order_id = ${o.orderId}`;
    expect(row!.status).toBe("CREATED");
  });

  it("books from the webhook alone when the browser closed after paying", async () => {
    const devotee = await signIn(h, uniqueEmail("closed"));
    const held = await hold(devotee, paidSlots[3]!).expect(201);
    const o = await order(devotee, held.body.id);
    await webhook({
      event: "payment.failed",
      payload: {
        payment: { entity: { id: payId(), order_id: o.orderId, error_description: "Card declined" } },
      },
    }).expect(200);
    const [failed] =
      await sql`select status, failure_reason from payments where provider_order_id = ${o.orderId}`;
    expect(failed).toMatchObject({ status: "FAILED", failure_reason: "Card declined" });
    // A retry in the same Checkout succeeds.
    await webhook(captured(o.orderId, payId())).expect(200);
    const mine = await devotee.get("/v1/me/bookings").expect(200);
    expect(mine.body.items.some((b: { amountPaise: number }) => b.amountPaise === 60_000)).toBe(true);
  });

  it("refunds automatically when the payment arrives after the hold expired", async () => {
    const devotee = await signIn(h, uniqueEmail("late"));
    const held = await hold(devotee, paidSlots[4]!).expect(201);
    const o = await order(devotee, held.body.id);
    await sql`update booking_holds set expires_at = now() - interval '1 minute' where id = ${held.body.id}`;
    const pid = payId();
    const res = await devotee
      .post("/v1/payments/verify")
      .set("origin", ORIGIN)
      .send({
        orderId: o.orderId,
        paymentId: pid,
        signature: signCheckout(o.orderId, pid, KEYS.RAZORPAY_KEY_SECRET),
      })
      .expect(200);
    expect(res.body).toMatchObject({
      status: "REFUND_PENDING",
      bookingRef: null,
      refundReason: "HOLD_EXPIRED",
    });
    await h.dispatcher.runOnce();
    expect(calls.some((c) => c.path === `/payments/${pid}/refund` && c.body.amount === 60_000)).toBe(true);
    const [row] = await sql`select status, refunded_at from payments where provider_order_id = ${o.orderId}`;
    expect(row!.status).toBe("REFUNDED");
    expect(row!.refunded_at).not.toBeNull();
  });

  it("refunds when a paid booking is cancelled", async () => {
    const devotee = await signIn(h, uniqueEmail("cancel"));
    const held = await hold(devotee, paidSlots[5]!).expect(201);
    const o = await order(devotee, held.body.id);
    const pid = payId();
    const res = await devotee
      .post("/v1/payments/verify")
      .set("origin", ORIGIN)
      .send({
        orderId: o.orderId,
        paymentId: pid,
        signature: signCheckout(o.orderId, pid, KEYS.RAZORPAY_KEY_SECRET),
      })
      .expect(200);
    await devotee
      .post(`/v1/bookings/${res.body.bookingRef}/cancel`)
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({})
      .expect(200);
    await h.dispatcher.runOnce();
    await h.dispatcher.runOnce();
    const p = await devotee.get(`/v1/bookings/${res.body.bookingRef}/payment`).expect(200);
    expect(p.body).toMatchObject({ status: "REFUNDED", refundReason: "CANCELLED_BY_USER" });
    // Razorpay confirming the refund later changes nothing.
    await webhook({
      event: "refund.processed",
      payload: { refund: { entity: { id: "rfnd_x1", payment_id: pid, status: "processed" } } },
    }).expect(200);
  });

  it("the app's payment page opens Checkout and the signed callback returns to the app", async () => {
    const devotee = await signIn(h, uniqueEmail("app"));
    const held = await hold(devotee, paidSlots[6]!).expect(201);
    const o = await order(devotee, held.body.id);
    expect(o.appCheckoutUrl).toContain(`/v1/payments/app-checkout?order=${o.orderId}`);
    const api = request(h.app.getHttpServer());
    const pageRes = await api.get("/v1/payments/app-checkout").query({ order: o.orderId }).expect(200);
    expect(pageRes.text).toContain(o.orderId);
    expect(pageRes.text).toContain("TEST");
    expect(pageRes.headers["content-security-policy"]).toContain("https://api.razorpay.com");

    const pid = payId();
    const cb = await api
      .post("/v1/payments/app-callback")
      .set("origin", "https://api.razorpay.com") // a cross-site form post from Razorpay's page
      .type("form")
      .send({
        razorpay_order_id: o.orderId,
        razorpay_payment_id: pid,
        razorpay_signature: signCheckout(o.orderId, pid, KEYS.RAZORPAY_KEY_SECRET),
      })
      .expect(302);
    expect(cb.headers.location).toMatch(
      /^mandirdarshan:\/\/payment\?status=paid&ref=[0-9A-HJKMNP-TV-Z]{10}$/,
    );
    const forged = await api
      .post("/v1/payments/app-callback")
      .type("form")
      .send({
        razorpay_order_id: o.orderId,
        razorpay_payment_id: payId(),
        razorpay_signature: "0".repeat(64),
      })
      .expect(302);
    expect(forged.headers.location).toBe("mandirdarshan://payment?status=failed");
    // Paid order: the page no longer offers payment.
    await api.get("/v1/payments/app-checkout").query({ order: o.orderId }).expect(404);
  });

  it("prices only on demo temples, in the API and in the database", async () => {
    const platform = await signInPlatformAdmin(h);
    const real = await createTempleWithAdmin(h, platform, "INFO_ONLY");
    await expect(
      sql`update darshan_types set price_paise = 100 where temple_id = ${real.templeId}`,
    ).resolves.toBeDefined(); // no rows for an INFO_ONLY temple: nothing to refuse
    const [demoType] = await sql`select id from darshan_types where temple_id = ${templeId} limit 1`;
    await sql`update darshan_types set price_paise = 500 where id = ${demoType!.id}`; // demo: allowed
    await sql.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`update temples set booking_mode = 'NATIVE' where id = ${templeId}`;
    });
    await expect(sql`update darshan_types set price_paise = 600 where id = ${demoType!.id}`).rejects.toThrow(
      /demo temples only/,
    );
    await sql.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`update temples set booking_mode = 'DEMO' where id = ${templeId}`;
    });
    await sql`update darshan_types set price_paise = 30000 where id = ${demoType!.id}`;
  });
});

describe("paid darshan without Razorpay keys", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  });
  afterAll(() => h.close());

  it("says payments are off and refuses to start one", async () => {
    const api = request(h.app.getHttpServer());
    expect((await api.get("/v1/payments/options").expect(200)).body).toEqual({ enabled: false, mode: null });
    const devotee = await signIn(h, uniqueEmail("nokeys"));
    const res = await devotee
      .post("/v1/payments/orders")
      .set("origin", ORIGIN)
      .send({ holdId: randomUUID(), attendees: [{ displayName: "A", ageBand: "ADULT" }] })
      .expect(503);
    expect(ProblemDetails.parse(res.body).code).toBe("PAYMENTS_UNAVAILABLE");
  });
});
