import { MeResponse, ProblemDetails } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DATABASE_URL,
  type Harness,
  ORIGIN,
  otpFrom,
  signIn,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";

describe("identity: email OTP sign-in and /me", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  });
  afterAll(() => h.close());

  it("rejects /me without a session using problem+json", async () => {
    const res = await request(h.app.getHttpServer())
      .get("/v1/me")
      .expect("Cache-Control", /no-store/)
      .expect(401);
    expect(ProblemDetails.parse(res.body).code).toBe("UNAUTHENTICATED");
  });

  it("signs in with an emailed OTP, normalises the email, and returns /me", async () => {
    const email = uniqueEmail("devotee");
    const agent = await signIn(h, email.toUpperCase());
    const me = MeResponse.parse(
      (
        await agent
          .get("/v1/me")
          .expect("Cache-Control", /no-store/)
          .expect(200)
      ).body,
    );
    expect(me).toMatchObject({ email, platformRoles: [], memberships: [], preferredLocale: "en" });
  });

  it("does not store the OTP in plain text", async () => {
    const email = uniqueEmail("hash");
    await request(h.app.getHttpServer())
      .post("/v1/auth/email-otp/send-verification-otp")
      .set("origin", ORIGIN)
      .send({ email, type: "sign-in" })
      .expect(200);
    const otp = otpFrom(h.mailbox.latestTo(email)!.subject);
    const sql = postgres(DATABASE_URL, { max: 1 });
    const rows = await sql`select value from verifications where identifier like ${"%" + email + "%"}`;
    await sql.end();
    expect(rows.length).toBe(1);
    expect(String(rows[0]!.value)).not.toContain(otp);
  });

  it("invalidates the OTP after too many wrong attempts", async () => {
    const email = uniqueEmail("brute");
    const server = h.app.getHttpServer();
    await request(server)
      .post("/v1/auth/email-otp/send-verification-otp")
      .set("origin", ORIGIN)
      .send({ email, type: "sign-in" })
      .expect(200);
    const otp = otpFrom(h.mailbox.latestTo(email)!.subject);
    const wrong = otp === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) {
      const r = await request(server)
        .post("/v1/auth/sign-in/email-otp")
        .set("origin", ORIGIN)
        .send({ email, otp: wrong });
      expect(r.status).toBeGreaterThanOrEqual(400);
    }
    const final = await request(server)
      .post("/v1/auth/sign-in/email-otp")
      .set("origin", ORIGIN)
      .send({ email, otp });
    expect(final.status).toBeGreaterThanOrEqual(400);
  });

  it("updates the profile, validates input and writes an audit entry", async () => {
    const email = uniqueEmail("profile");
    const agent = await signIn(h, email);
    const bad = await agent.patch("/v1/me").set("origin", ORIGIN).send({ preferredLocale: "fr" }).expect(400);
    expect(ProblemDetails.parse(bad.body).code).toBe("VALIDATION_FAILED");
    await agent.patch("/v1/me").set("origin", ORIGIN).send({}).expect(400);

    const res = await agent
      .patch("/v1/me")
      .set("origin", ORIGIN)
      .send({ name: "Ramesh Kumar", preferredLocale: "hi" })
      .expect(200);
    expect(MeResponse.parse(res.body)).toMatchObject({ name: "Ramesh Kumar", preferredLocale: "hi" });

    const sql = postgres(DATABASE_URL, { max: 1 });
    const audit = await sql`select action, after from audit_log where actor_email = ${email} order by at`;
    await sql.end();
    expect(audit.map((a) => a.action)).toEqual(["user.signed_up", "user.profile_updated"]);
    expect(audit[1]!.after).toMatchObject({ name: "Ramesh Kumar", preferredLocale: "hi" });
  });

  it("signs out and the session stops working", async () => {
    const agent = await signIn(h, uniqueEmail("signout"));
    await agent.get("/v1/me").expect(200);
    await agent.post("/v1/auth/sign-out").set("origin", ORIGIN).send({}).expect(200);
    await agent.get("/v1/me").expect(401);
  });

  it("rejects state-changing requests from untrusted origins (CSRF defence)", async () => {
    const evil = "https://evil.example";
    const otp = await request(h.app.getHttpServer())
      .post("/v1/auth/email-otp/send-verification-otp")
      .set("origin", evil)
      .send({ email: uniqueEmail("csrf"), type: "sign-in" });
    expect(otp.status).toBe(403);
    const agent = await signIn(h, uniqueEmail("csrf2"));
    const patch = await agent.patch("/v1/me").set("origin", evil).send({ name: "Hacked" });
    expect(patch.status).toBe(403);
    expect(ProblemDetails.parse(patch.body).code).toBe("FORBIDDEN");
    // Safe methods and non-browser clients (no Origin header) are unaffected.
    await agent.get("/v1/me").set("origin", evil).expect(200);
    await agent.patch("/v1/me").send({ name: "Native App" }).expect(200);
  });
});

describe("identity: OTP rate limiting", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness({ AUTH_OTP_SENDS_PER_MINUTE: "2" });
  });
  afterAll(() => h.close());

  it("returns 429 after the per-minute OTP send limit", async () => {
    const server = h.app.getHttpServer();
    const ip = `203.0.113.${Math.floor(Math.random() * 250) + 1}, 198.51.100.${Math.floor(Math.random() * 250) + 1}`;
    const send = () =>
      request(server)
        .post("/v1/auth/email-otp/send-verification-otp")
        .set("origin", ORIGIN)
        .set("x-forwarded-for", ip)
        .send({ email: uniqueEmail("rl"), type: "sign-in" });
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(429);
  });

  it("never limits reading the session (every page view does it; temple Wi-Fi shares one IP)", async () => {
    const server = h.app.getHttpServer();
    const ip = `203.0.113.${Math.floor(Math.random() * 250) + 1}, 198.51.100.${Math.floor(Math.random() * 250) + 1}`;
    for (let i = 0; i < 120; i++) {
      await request(server).get("/v1/auth/get-session").set("x-forwarded-for", ip).expect(200);
    }
  });
});
