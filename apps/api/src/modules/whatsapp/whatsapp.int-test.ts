import { createHmac, randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapPlatformAdmin } from "../../cli/bootstrap-admin.js";
import { seedDemoSchedules, seedDemoTemples } from "../../cli/seed-demo.js";
import {
  DATABASE_URL,
  type Harness,
  ORIGIN,
  otpFrom,
  signIn,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";
import { TEMPLE_EMERGENCY_STARTED } from "@mds/contracts";
import { DRIZZLE } from "../../infra/database/database.module.js";
import type { Tx } from "../../infra/database/transaction.js";
import { OutboxWriter } from "../outbox/index.js";
import { WhatsappConversationService } from "./index.js";

/**
 * WhatsApp booking and Narad ji (ADR-048) through the real API and database. Only Meta's Graph API is faked:
 * every outgoing message is recorded so the tests can read what the devotee would see.
 */
const KEYS = {
  WHATSAPP_ACCESS_TOKEN: "fake-access-token-value",
  WHATSAPP_PHONE_NUMBER_ID: "109876543210",
  WHATSAPP_APP_SECRET: "fake-app-secret-value",
  WHATSAPP_VERIFY_TOKEN: "fake-verify-token",
};
type Sent = { to: string; type: string; body: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any -- free-form Graph API JSON
const sent: Sent[] = [];
let uploads = 0;
const realFetch = globalThis.fetch;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("https://graph.facebook.com/")) {
    const json = (o: unknown) =>
      new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${KEYS.WHATSAPP_ACCESS_TOKEN}`);
    if (url.endsWith(`/${KEYS.WHATSAPP_PHONE_NUMBER_ID}/media`)) {
      uploads += 1;
      return json({ id: `media-${uploads}` });
    }
    if (url.endsWith(`/${KEYS.WHATSAPP_PHONE_NUMBER_ID}/messages`)) {
      const body = JSON.parse(String(init?.body)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- see above
      sent.push({ to: body.to, type: body.type, body });
      return json({ messages: [{ id: `wamid.${randomBytes(6).toString("hex")}` }] });
    }
    return new Response("{}", { status: 404 });
  }
  return realFetch(input, init);
});

describe("WhatsApp booking and Narad ji", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let convo: WhatsappConversationService;
  const phone = `91${Math.floor(7e9 + Math.random() * 1e9)}`;
  const email = uniqueEmail("wa");
  let n = 0;

  beforeAll(async () => {
    h = await startHarness(KEYS);
    sql = postgres(DATABASE_URL, { max: 2 });
    const adminEmail = uniqueEmail("waadmin");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, adminEmail);
    const actor = { userId, email: adminEmail, name: "Admin", platformRoles: ["platform_admin" as const] };
    await seedDemoTemples(h.app, actor);
    await seedDemoSchedules(h.app, actor);
    convo = h.app.get(WhatsappConversationService);
  });
  afterAll(async () => {
    await sql.end();
    await h.close();
  });
  beforeEach(() => {
    sent.length = 0;
  });

  const payload = (message: Record<string, unknown>, from = phone) => ({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "waba",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: {
                phone_number_id: KEYS.WHATSAPP_PHONE_NUMBER_ID,
                display_phone_number: "15550000000",
              },
              messages: [{ from, timestamp: "1", ...message }],
            },
          },
        ],
      },
    ],
  });
  const post = (body: unknown, secret = KEYS.WHATSAPP_APP_SECRET) => {
    const raw = JSON.stringify(body);
    const sig = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
    return request(h.app.getHttpServer())
      .post("/v1/whatsapp/webhook")
      .set("content-type", "application/json")
      .set("x-hub-signature-256", sig)
      .send(raw);
  };
  /** Sends one message as Meta would and waits until the reply has gone out. */
  const say = async (message: Record<string, unknown>, from = phone) => {
    const before = sent.length;
    await post(payload({ id: `wamid.in.${++n}.${randomBytes(4).toString("hex")}`, ...message }, from)).expect(
      200,
    );
    await convo.idle();
    return sent.slice(before).filter((s) => s.to === from);
  };
  const text = (body: string, from?: string) => say({ type: "text", text: { body } }, from);
  const tap = (id: string, kind: "button_reply" | "list_reply" = "list_reply") =>
    say({ type: "interactive", interactive: { type: kind, [kind]: { id, title: "x" } } });
  const last = (out: Sent[]) => out[out.length - 1]!;
  const textOf = (m: Sent): string =>
    m.type === "text"
      ? m.body.text.body
      : m.type === "image"
        ? m.body.image.caption
        : m.body.interactive.body.text;
  const rows = (m: Sent): { id: string; title: string; description?: string }[] =>
    m.body.interactive.action.sections[0].rows;

  it("answers Meta's webhook check only with the right verify token", async () => {
    const api = request(h.app.getHttpServer());
    const ok = await api
      .get("/v1/whatsapp/webhook")
      .query({
        "hub.mode": "subscribe",
        "hub.verify_token": KEYS.WHATSAPP_VERIFY_TOKEN,
        "hub.challenge": "12345",
      })
      .expect(200);
    expect(ok.text).toBe("12345");
    await api
      .get("/v1/whatsapp/webhook")
      .query({ "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "12345" })
      .expect(403);
  });

  it("refuses messages without Meta's signature", async () => {
    await post(payload({ id: "wamid.forged", type: "text", text: { body: "hi" } }), "not-the-secret").expect(
      401,
    );
    await convo.idle();
    expect(sent).toHaveLength(0);
  });

  it("greets with the menu", async () => {
    const out = await text("hi");
    expect(out).toHaveLength(1);
    expect(out[0]!.type).toBe("interactive");
    expect(out[0]!.body.interactive.action.buttons.map((b: { reply: { id: string } }) => b.reply.id)).toEqual(
      ["menu:book", "menu:bookings", "menu:ask"],
    );
  });

  it("links the number with an email code, then books free darshan and sends the QR pass", async () => {
    expect(textOf(last(await tap("menu:book", "button_reply")))).toMatch(/email/i);
    expect(textOf(last(await text("not an email")))).toMatch(/does not look like/);
    expect(textOf(last(await text(email)))).toContain(email);
    const otp = otpFrom(h.mailbox.latestTo(email)!.subject);
    expect(textOf(last(await text("000000")))).toMatch(/did not work/);

    const linked = await text(otp);
    expect(textOf(linked[0]!)).toMatch(/Linked/);
    const temples = rows(last(linked));
    const ganesh = temples.find((r) => r.id === "t:demo-ganesh-mandir-pune");
    expect(ganesh?.description).toContain("DEMO");

    const types = rows(last(await tap(ganesh!.id)));
    const free = types.find((r) => !r.description?.includes("₹"))!;
    expect(free).toBeDefined();
    const days = rows(last(await tap(free.id)));
    expect(days.length).toBeGreaterThan(0);
    const slots = rows(last(await tap(days[0]!.id)));
    const pax = rows(last(await tap(slots[0]!.id)));
    expect(pax[0]!.id).toBe("p:1");
    expect(textOf(last(await tap("p:2")))).toMatch(/2 place\(s\) held/);
    expect(textOf(last(await text("Sita")))).toMatch(/exactly 2/);
    const ask = last(await text("Sita Devi, Ram Kumar"));
    expect(ask.body.interactive.action.buttons[0].reply.id).toBe("c:yes");

    const done = last(await tap("c:yes", "button_reply"));
    expect(done.type).toBe("image");
    expect(done.body.image.id).toMatch(/^media-/);
    const caption = textOf(done);
    expect(caption).toMatch(/Booked! Reference/);
    expect(caption).toMatch(/DEMO temple/);
    const ref = /Reference (\S+)/.exec(caption)![1]!;
    const [booking] =
      await sql`select b.pax, b.status, u.email from bookings b join users u on u.id = b.user_id
      where b.ref = ${ref}`;
    expect(booking).toMatchObject({ pax: 2, status: "CONFIRMED", email });
    const names =
      await sql`select display_name from booking_attendees a join bookings b on b.id = a.booking_id
      where b.ref = ${ref} order by display_name`;
    expect(names.map((r) => r.display_name)).toEqual(["Ram Kumar", "Sita Devi"]);

    const mine = await text("my bookings");
    expect(textOf(last(mine))).toContain(ref);

    // Emergency mode (ADR-049): a devotee booked that day who wrote to us recently gets the message here too.
    const [b] = await sql`select temple_id, local_date as day from bookings where ref = ${ref}`;
    await h.app.get(DRIZZLE).transaction((tx: Tx) =>
      h.app.get(OutboxWriter).enqueue(tx, {
        eventType: TEMPLE_EMERGENCY_STARTED,
        aggregateType: "temple_emergency",
        aggregateId: randomUUID(),
        templeId: b!.temple_id,
        payload: {
          emergencyId: randomUUID(),
          templeId: b!.temple_id,
          templeSlug: "demo-ganesh-mandir-pune",
          templeName: "Demo Ganesh Mandir",
          message: "Queue closed for one hour due to heavy rain.",
          localDate: b!.day,
          demo: true,
        },
      }),
    );
    const before = sent.length;
    await h.dispatcher.runOnce();
    const alert = sent.slice(before).find((m) => m.to === phone);
    expect(alert && textOf(alert)).toMatch(/Emergency at Demo Ganesh Mandir[\s\S]*heavy rain/);
  });

  it("handles a repeated delivery of the same message once", async () => {
    const message = {
      id: `wamid.dup.${randomBytes(4).toString("hex")}`,
      type: "text",
      text: { body: "menu" },
    };
    await post(payload(message)).expect(200);
    await post(payload(message)).expect(200);
    await convo.idle();
    expect(sent).toHaveLength(1);
  });

  it("sends paid darshan to the website to pay", async () => {
    const temples = rows(last(await tap("menu:book", "button_reply")));
    const types = rows(last(await tap(temples.find((r) => r.id === "t:demo-ganesh-mandir-pune")!.id)));
    const paid = types.find((r) => r.description?.includes("₹"))!;
    const days = rows(last(await tap(paid.id)));
    const slots = rows(last(await tap(days[0]!.id)));
    const reply = textOf(last(await tap(slots[0]!.id)));
    expect(reply).toMatch(/website/);
    expect(reply).toContain("/book?slot=");
  });

  it("lets Narad ji answer any other question, in the person's language", async () => {
    const en = textOf(last(await text("When does Demo Ganesh Mandir Pune open?")));
    expect(en.length).toBeGreaterThan(20);
    const hi = textOf(last(await text("नमस्ते")));
    expect(hi).toMatch(/नमस्ते/);
    const back = textOf(last(await text("english")));
    expect(back).toMatch(/^🙏 Namaste/);
  });

  it("asks a new number to link before showing bookings, and lists nothing for strangers", async () => {
    const stranger = `91${Math.floor(6e9 + Math.random() * 1e9)}`;
    expect(textOf(last(await text("my bookings", stranger)))).toMatch(/email/i);
  });

  it("includes the number in the data export and unlinks it when the account is deleted", async () => {
    const web = await signIn(h, email);
    const exp = await web.get("/v1/me/export").expect(200);
    expect(exp.body.whatsappNumbers).toEqual([expect.objectContaining({ number: `+${phone}` })]);
    await web.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
    expect(await sql`select 1 from whatsapp_links where wa_id = ${phone}`).toHaveLength(0);
    expect(textOf(last(await text("my bookings")))).toMatch(/email/i);
  });
});
