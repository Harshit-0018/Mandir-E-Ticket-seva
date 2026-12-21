/** Integration-test harness: real PostgreSQL + PostGIS, real cache, captured email. */
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createApp } from "../app.factory.js";
import { bootstrapPlatformAdmin } from "../cli/bootstrap-admin.js";
import { runMigrations } from "../db/migrate.js";
import { EMAIL_SENDER } from "../modules/notifications/index.js";
import type { CaptureEmailSender } from "../modules/notifications/infra/email-senders.js";
import { OutboxDispatcher } from "../modules/outbox/index.js";

export type Agent = ReturnType<typeof request.agent>;

export const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/mds_test";
export const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
export const ORIGIN = "http://localhost:3001";

export function setTestEnv(overrides: Record<string, string> = {}): void {
  delete process.env.AUTH_BASE_URL; // only a test that asks for one gets one
  Object.assign(process.env, {
    DATABASE_URL,
    REDIS_URL,
    NODE_ENV: "test",
    NARAD_AI_FREE_ONLY: "false",
    LOG_LEVEL: "silent",
    AUTH_SECRET: "test-secret-test-secret-test-secret-0001",
    EMAIL_TRANSPORT: "capture",
    PUSH_TRANSPORT: "capture",
    AUTH_RATE_LIMIT: "true",
    AUTH_OTP_SENDS_PER_MINUTE: "1000",
    AUTH_SIGNINS_PER_MINUTE: "1000",
    CORS_ORIGINS: ORIGIN,
    CONSOLE_URL: "http://console.test",
    // Google sign-in is off unless a test turns it on (ADR-045).
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
    RAZORPAY_KEY_ID: "",
    WHATSAPP_ACCESS_TOKEN: "",
    WHATSAPP_PHONE_NUMBER_ID: "",
    WHATSAPP_APP_SECRET: "",
    WHATSAPP_VERIFY_TOKEN: "",
    RAZORPAY_KEY_SECRET: "",
    RAZORPAY_WEBHOOK_SECRET: "",
    ...overrides,
  });
}

export interface Harness {
  app: INestApplication;
  mailbox: CaptureEmailSender;
  dispatcher: OutboxDispatcher;
  close(): Promise<void>;
}

export async function startHarness(envOverrides: Record<string, string> = {}): Promise<Harness> {
  setTestEnv(envOverrides);
  await runMigrations(DATABASE_URL);
  const app = await createApp({ silent: true });
  await app.init();
  return {
    app,
    mailbox: app.get<CaptureEmailSender>(EMAIL_SENDER),
    dispatcher: app.get(OutboxDispatcher),
    close: () => app.close(),
  };
}

export const uniqueEmail = (label = "user") => `${label}-${randomUUID().slice(0, 8)}@test.example`;
export const uniqueSlug = (label = "temple") => `${label}-${randomUUID().slice(0, 8)}`;

export function otpFrom(subject: string): string {
  const m = /\b(\d{6})\b/.exec(subject);
  if (!m?.[1]) throw new Error(`No OTP in "${subject}"`);
  return m[1];
}

/** Signs in through the real Better Auth OTP flow and returns a cookie-carrying agent. */
export async function signIn(h: Harness, email: string): Promise<Agent> {
  const agent = request.agent(h.app.getHttpServer());
  await agent
    .post("/v1/auth/email-otp/send-verification-otp")
    .set("origin", ORIGIN)
    .send({ email, type: "sign-in" })
    .expect(200);
  const otp = otpFrom(h.mailbox.latestTo(email)!.subject);
  await agent.post("/v1/auth/sign-in/email-otp").set("origin", ORIGIN).send({ email, otp }).expect(200);
  return agent;
}

export async function signInPlatformAdmin(h: Harness) {
  const email = uniqueEmail("admin");
  await bootstrapPlatformAdmin(DATABASE_URL, email);
  return { email, agent: await signIn(h, email) };
}

/** Creates a temple as platform admin, invites `adminEmail`, delivers the email, and accepts it. */
export async function createTempleWithAdmin(
  h: Harness,
  platform: { agent: Agent },
  bookingMode: "DEMO" | "INFO_ONLY" | "EXTERNAL_OFFICIAL" = "DEMO",
) {
  const adminEmail = uniqueEmail("tadmin");
  const res = await platform.agent
    .post("/v1/admin/temples")
    .set("origin", ORIGIN)
    .send({ slug: uniqueSlug(), name: "Test Temple", bookingMode, adminEmail })
    .expect(201);
  const templeId = res.body.id as string;
  await h.dispatcher.runOnce();
  const token = invitationTokenFor(h, adminEmail);
  const admin = await signIn(h, adminEmail);
  await admin.post("/v1/invitations/accept").set("origin", ORIGIN).send({ token }).expect(200);
  return { templeId, adminEmail, admin };
}

export function invitationTokenFor(h: Harness, email: string): string {
  const mail = [...h.mailbox.sent].reverse().find((x) => x.to === email && x.text.includes("#token="));
  const m = /#token=([A-Za-z0-9_-]+)/.exec(mail?.text ?? "");
  if (!m?.[1]) throw new Error(`No invitation email for ${email}`);
  return decodeURIComponent(m[1]);
}

// Tests disable the continuous worker. A directory import now creates several
// batches of due events. Deliver them in the publishing suite's capture mailbox
// before later suites exercise individual invitations and notifications.
export async function flushDirectoryEvents(h: Harness) {
  for (let batch = 0; batch < 20; batch++) {
    if ((await h.dispatcher.runOnce(50)) < 50) return;
  }
  throw new Error("Unexpected directory event backlog");
}
