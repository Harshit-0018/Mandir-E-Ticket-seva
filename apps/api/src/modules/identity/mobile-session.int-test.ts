import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Harness, ORIGIN, startHarness, uniqueEmail } from "../../test-support/harness.js";

const otpFrom = (subject: string) => /\b(\d{6})\b/.exec(subject)![1]!;

/** The mobile app (ADR-036) signs in without cookies or an Origin header and uses a signed bearer token. */
describe("mobile app session (bearer token)", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  });
  afterAll(() => h.close());

  it("signs in without cookies, uses the token for the API, and signs out", async () => {
    const api = request(h.app.getHttpServer());
    const email = uniqueEmail("mobile");
    await api.post("/v1/auth/email-otp/send-verification-otp").send({ email, type: "sign-in" }).expect(200);
    const otp = otpFrom(h.mailbox.latestTo(email)!.subject);
    const signedIn = await api.post("/v1/auth/sign-in/email-otp").send({ email, otp }).expect(200);
    const token = signedIn.headers["set-auth-token"] as string;
    expect(token).toMatch(/^[\w-]+\.[\w%+/=-]+$/);
    const auth = { authorization: `Bearer ${token}` };

    const me = await api.get("/v1/me").set(auth).expect(200);
    expect(me.body.email).toBe(email);
    // A state-changing API call with the token (no Origin header, no cookie) is accepted.
    await api.patch("/v1/me").set(auth).send({ name: "Mobile Devotee" }).expect(200);
    expect((await api.get("/v1/me").set(auth).expect(200)).body.name).toBe("Mobile Devotee");

    // A tampered or unsigned token is refused.
    await api
      .get("/v1/me")
      .set({ authorization: `Bearer ${token.split(".")[0]}` })
      .expect(401);
    await api
      .get("/v1/me")
      .set({ authorization: `Bearer ${token}x` })
      .expect(401);

    // The token is exposed to browsers too (Expo web), and cookie sessions keep working as before.
    const cors = await api
      .post("/v1/auth/email-otp/send-verification-otp")
      .set("origin", ORIGIN)
      .send({ email, type: "sign-in" })
      .expect(200);
    expect(String(cors.headers["access-control-expose-headers"])).toContain("set-auth-token");

    await api.post("/v1/auth/sign-out").set(auth).send({}).expect(200);
    await api.get("/v1/me").set(auth).expect(401);
  });
});
