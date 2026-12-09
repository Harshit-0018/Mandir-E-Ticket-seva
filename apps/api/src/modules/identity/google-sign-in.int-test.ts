import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  DATABASE_URL,
  type Harness,
  ORIGIN,
  signIn,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";

/**
 * "Continue with Google" (ADR-045) through the real Better Auth flow. Only Google's token endpoint is faked:
 * it answers with an ID token for whoever the test says signed in.
 */
let googleUser: { sub: string; email: string; name: string; email_verified: boolean } | null = null;

function fakeIdToken(claims: object): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "RS256", typ: "JWT", kid: "test" })}.${b64({
    iss: "https://accounts.google.com",
    aud: "test-client-id.apps.googleusercontent.com",
    picture: "https://example.com/photo.jpg",
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...claims,
  })}.c2lnbmF0dXJl`;
}

const realFetch = globalThis.fetch;
/** The redirect_uri Better Auth sent with the last token exchange (must equal the one Google saw). */
let tokenRedirectUri: string | null = null;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("https://oauth2.googleapis.com/token")) {
    tokenRedirectUri = new URLSearchParams(String(init?.body ?? "")).get("redirect_uri");
    return new Response(
      JSON.stringify({
        access_token: "ya29.fake-access-token",
        refresh_token: "1//fake-refresh",
        id_token: fakeIdToken(googleUser!),
        expires_in: 3599,
        token_type: "Bearer",
        scope: "openid email profile",
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }
  return realFetch(input, init);
});

const KEYS = {
  GOOGLE_CLIENT_ID: "test-client-id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-client-secret-value",
};

describe("Continue with Google", () => {
  let h: Harness;
  let sql: postgres.Sql;
  beforeAll(async () => {
    h = await startHarness(KEYS);
    sql = postgres(DATABASE_URL, { max: 1 });
  });
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  /** Runs the website flow: start → Google (faked) → our callback. Returns the agent and Google's URL. */
  async function websiteSignIn(user: NonNullable<typeof googleUser>) {
    googleUser = user;
    const agent = request.agent(h.app.getHttpServer());
    const start = await agent
      .post("/v1/auth/sign-in/social")
      .set("origin", ORIGIN)
      .send({ provider: "google", callbackURL: `${ORIGIN}/bookings`, errorCallbackURL: `${ORIGIN}/sign-in` })
      .expect(200);
    const google = new URL(start.body.url as string);
    const cb = await agent
      .get("/v1/auth/callback/google")
      .query({ code: "fake-code", state: google.searchParams.get("state") })
      .expect(302);
    return { agent, google, redirect: cb.headers.location as string };
  }

  it("says Google is available and where the app starts it", async () => {
    const res = await request(h.app.getHttpServer()).get("/v1/sign-in/options").expect(200);
    expect(res.body).toEqual({
      google: true,
      googleMobileStartUrl: "http://localhost:4000/v1/sign-in/google/mobile",
    });
  });

  it("asks Google only for name and email, signs a new devotee in, and keeps no photo or Google tokens", async () => {
    const email = uniqueEmail("google-new");
    const { agent, google, redirect } = await websiteSignIn({
      sub: `g-${randomBytes(6).toString("hex")}`,
      email,
      name: "Sita Devi",
      email_verified: true,
    });
    expect(google.origin).toBe("https://accounts.google.com");
    expect(google.searchParams.get("scope")).toBe("openid email profile");
    expect(google.searchParams.get("redirect_uri")).toBe("http://localhost:4000/v1/auth/callback/google");
    expect(google.searchParams.get("prompt")).toBe("select_account");
    expect(redirect).toBe(`${ORIGIN}/bookings`);

    const me = await agent.get("/v1/me").expect(200);
    expect(me.body).toMatchObject({ email, name: "Sita Devi" });
    const [user] = await sql`select id, image from users where email = ${email}`;
    expect(user!.image).toBeNull();
    const [acc] =
      await sql`select provider_id, access_token, refresh_token, id_token from accounts where user_id = ${user!.id}`;
    expect(acc).toEqual({ provider_id: "google", access_token: null, refresh_token: null, id_token: null });
    const [audit] =
      await sql`select action from audit_log where entity_id = ${user!.id} and action = 'user.signed_up'`;
    expect(audit).toBeTruthy();
  });

  it("opens the existing account when the email already signed in with a code", async () => {
    const email = uniqueEmail("google-link");
    const otpAgent = await signIn(h, email);
    const before = (await otpAgent.get("/v1/me").expect(200)).body.id as string;

    const { agent } = await websiteSignIn({
      sub: `g-${randomBytes(6).toString("hex")}`,
      email,
      name: "Ram",
      email_verified: true,
    });
    expect((await agent.get("/v1/me").expect(200)).body.id).toBe(before);
    const users = await sql`select id from users where email = ${email}`;
    expect(users).toHaveLength(1);
    const providers = (
      await sql`select provider_id from accounts where user_id = ${before} order by provider_id`
    ).map((r) => r.provider_id);
    expect(providers).toContain("google");
  });

  it("refuses a callback with a forged state", async () => {
    googleUser = { sub: "g-x", email: uniqueEmail("forged"), name: "X", email_verified: true };
    const res = await request(h.app.getHttpServer())
      .get("/v1/auth/callback/google")
      .query({ code: "fake-code", state: "not-a-real-state" });
    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(/error=/);
    expect(((res.headers["set-cookie"] as unknown as string[] | undefined) ?? []).join(";")).not.toMatch(
      /mds\.session_token=[^;]/,
    );
  });

  describe("app flow (phone browser → one-time code → token)", () => {
    const pair = () => {
      const verifier = randomBytes(32).toString("base64url");
      return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
    };

    async function appCode(challenge: string, email: string) {
      googleUser = {
        sub: `g-${randomBytes(6).toString("hex")}`,
        email,
        name: "App User",
        email_verified: true,
      };
      const browser = request.agent(h.app.getHttpServer());
      const start = await browser.get("/v1/sign-in/google/mobile").query({ challenge }).expect(302);
      const google = new URL(start.headers.location as string);
      expect(google.origin).toBe("https://accounts.google.com");
      const cb = await browser
        .get("/v1/auth/callback/google")
        .query({ code: "fake-code", state: google.searchParams.get("state") })
        .expect(302);
      const finish = new URL(cb.headers.location as string);
      expect(finish.pathname).toBe("/v1/sign-in/google/mobile/finish");
      const done = await browser.get(`${finish.pathname}${finish.search}`).expect(302);
      const back = new URL(done.headers.location as string);
      expect(back.protocol).toBe("mandirdarshan:");
      // The session itself never travels in the link, and the browser is signed out again.
      expect(done.headers.location).not.toMatch(/token/);
      expect((done.headers["set-cookie"] as unknown as string[]).join(";")).toMatch(/Max-Age=0/);
      return back.searchParams.get("code")!;
    }

    it("gives the app a session token for the code and the right verifier, once", async () => {
      const { verifier, challenge } = pair();
      const email = uniqueEmail("google-app");
      const code = await appCode(challenge, email);
      const api = request(h.app.getHttpServer());
      const ex = await api.post("/v1/sign-in/google/mobile/exchange").send({ code, verifier }).expect(200);
      const me = await api
        .get("/v1/me")
        .set({ authorization: `Bearer ${ex.body.token}` })
        .expect(200);
      expect(me.body.email).toBe(email);
      await api.post("/v1/sign-in/google/mobile/exchange").send({ code, verifier }).expect(401);
    });

    it("refuses a code without its verifier (an intercepted link is useless)", async () => {
      const { challenge } = pair();
      const code = await appCode(challenge, uniqueEmail("google-steal"));
      await request(h.app.getHttpServer())
        .post("/v1/sign-in/google/mobile/exchange")
        .send({ code, verifier: pair().verifier })
        .expect(401);
    });

    it("returns to the app with an error when Google sign-in did not complete", async () => {
      const { challenge } = pair();
      const res = await request(h.app.getHttpServer())
        .get("/v1/sign-in/google/mobile/finish")
        .query({ challenge, error: "access_denied" })
        .expect(302);
      expect(res.headers.location).toBe("mandirdarshan://auth?error=google");
    });

    it("validates its input", async () => {
      await request(h.app.getHttpServer())
        .get("/v1/sign-in/google/mobile")
        .query({ challenge: "short" })
        .expect(400);
      await request(h.app.getHttpServer())
        .post("/v1/sign-in/google/mobile/exchange")
        .send({ code: "x", verifier: "y" })
        .expect(400);
    });
  });

  it("keeps Google tokens out even when Google signs the same person in again", async () => {
    const email = uniqueEmail("google-again");
    const sub = `g-${randomBytes(6).toString("hex")}`;
    await websiteSignIn({ sub, email, name: "Again", email_verified: true });
    await websiteSignIn({ sub, email, name: "Again", email_verified: true });
    const rows =
      await sql`select a.access_token, a.id_token from accounts a join users u on u.id = a.user_id where u.email = ${email}`;
    expect(rows.every((r) => r.access_token === null && r.id_token === null)).toBe(true);
    const [{ n }] =
      (await sql`select count(*)::int as n from accounts a join users u on u.id = a.user_id where u.email = ${email} and a.provider_id = 'google'`) as unknown as [
        { n: number },
      ];
    expect(n).toBe(1);
  });
});

describe("Google sign-in without keys", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" });
  });
  afterAll(() => h.close());

  it("is hidden and cannot be started", async () => {
    const api = request(h.app.getHttpServer());
    expect((await api.get("/v1/sign-in/options").expect(200)).body).toEqual({
      google: false,
      googleMobileStartUrl: null,
    });
    const challenge = createHash("sha256").update("v".repeat(43)).digest("base64url");
    await api.get("/v1/sign-in/google/mobile").query({ challenge }).expect(404);
    const social = await api
      .post("/v1/auth/sign-in/social")
      .set("origin", ORIGIN)
      .send({ provider: "google", callbackURL: `${ORIGIN}/bookings` });
    expect(social.status).toBeGreaterThanOrEqual(400);
  });
});

describe("production-style address with the website's /backend pass-through (regression)", () => {
  // In production the public auth address is WEB_URL/backend (ADR-038). Better Auth must still answer at
  // /v1/auth/* (it routes by its baseURL's path), while Google is told the /backend address.
  let h: Harness;
  let sql: postgres.Sql;
  beforeAll(async () => {
    h = await startHarness({ ...KEYS, AUTH_BASE_URL: "http://localhost:3000/backend" });
    sql = postgres(DATABASE_URL, { max: 1 });
  });
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  it("email-code sign-in still works", async () => {
    const email = uniqueEmail("backend-otp");
    const agent = await signIn(h, email);
    expect((await agent.get("/v1/me").expect(200)).body.email).toBe(email);
  });

  it("Google uses the /backend redirect address for both steps and signs in", async () => {
    const email = uniqueEmail("backend-google");
    googleUser = { sub: `g-${randomBytes(6).toString("hex")}`, email, name: "Ravi", email_verified: true };
    const agent = request.agent(h.app.getHttpServer());
    const start = await agent
      .post("/v1/auth/sign-in/social")
      .set("origin", ORIGIN)
      .send({ provider: "google", callbackURL: `${ORIGIN}/bookings`, errorCallbackURL: `${ORIGIN}/sign-in` })
      .expect(200);
    const google = new URL(start.body.url as string);
    const expected = "http://localhost:3000/backend/v1/auth/callback/google";
    expect(google.searchParams.get("redirect_uri")).toBe(expected);
    const cb = await agent
      .get("/v1/auth/callback/google")
      .query({ code: "fake-code", state: google.searchParams.get("state") })
      .expect(302);
    expect(cb.headers.location).toBe(`${ORIGIN}/bookings`);
    expect(tokenRedirectUri).toBe(expected);
    expect((await agent.get("/v1/me").expect(200)).body.email).toBe(email);

    const options = await request(h.app.getHttpServer()).get("/v1/sign-in/options").expect(200);
    expect(options.body.googleMobileStartUrl).toBe("http://localhost:3000/backend/v1/sign-in/google/mobile");
  });
});
