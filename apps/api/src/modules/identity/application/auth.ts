import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer, emailOTP } from "better-auth/plugins";
import type { Env } from "../../../config/env.js";
import type { Database } from "../../../infra/database/database.module.js";
import type { EmailSender } from "../../notifications/index.js";
import { signInOtpEmail } from "../../notifications/index.js";
import { accounts, rateLimits, sessions, users, verifications } from "../infra/schema.js";

export const OTP_EXPIRES_SECONDS = 5 * 60;
export const OTP_ALLOWED_ATTEMPTS = 5;
export const AUTH_BASE_PATH = "/v1/auth";
/** Set by our Express layer from the proxy-resolved req.ip; any client-supplied value is overwritten. */
export const CLIENT_IP_HEADER = "x-mds-client-ip";

export interface AuthDeps {
  env: Env;
  db: Database;
  email: EmailSender;
  onUserCreated?: (user: { id: string; email: string }) => Promise<void>;
}

/**
 * Better Auth configuration (ADR-011): passwordless email OTP only, sessions in Postgres,
 * DB-backed rate limiting; browsers use cookies, the mobile app a signed bearer token. Phone OTP is added once DLT registration exists (OD-06).
 */
export function createAuth({ env, db, email, onUserCreated }: AuthDeps) {
  return betterAuth({
    appName: "Mandir Darshan Seva",
    baseURL: env.AUTH_BASE_URL,
    basePath: AUTH_BASE_PATH,
    secret: env.AUTH_SECRET,
    trustedOrigins: env.CORS_ORIGINS,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        rateLimit: rateLimits,
      },
    }),
    emailAndPassword: { enabled: false },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days rolling (devotees); console idle policy tightened in M7
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: env.AUTH_RATE_LIMIT,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/email-otp/send-verification-otp": { window: 60, max: env.AUTH_OTP_SENDS_PER_MINUTE },
        "/sign-in/email-otp": { window: 60, max: env.AUTH_SIGNINS_PER_MINUTE },
        // Reading the session happens on every page view; many devotees share one temple Wi-Fi IP, so it
        // must not use the sign-in budget (the general API limit still applies). Found in the M8 audit.
        "/get-session": false,
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      cookiePrefix: "mds",
      useSecureCookies: env.NODE_ENV === "production",
      database: { generateId: () => randomUUID() },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, email: user.email.toLowerCase(), name: user.name ?? "" },
          }),
          after: async (user) => {
            await onUserCreated?.({ id: user.id, email: user.email });
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: OTP_EXPIRES_SECONDS,
        allowedAttempts: OTP_ALLOWED_ATTEMPTS,
        storeOTP: "hashed",
        disableSignUp: false,
        async sendVerificationOTP({ email: to, otp }) {
          await email.send(signInOtpEmail(to, otp, OTP_EXPIRES_SECONDS / 60));
        },
      }),
      // Mobile app (R2, ADR-036): the session token travels as `Authorization: Bearer` (signed), returned
      // in `set-auth-token` at sign-in. No cookie means no ambient credential, so no CSRF exposure.
      bearer({ requireSignature: true }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export const AUTH = Symbol("AUTH");
