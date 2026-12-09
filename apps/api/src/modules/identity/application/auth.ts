import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer, emailOTP } from "better-auth/plugins";
import { authBaseUrl, authOrigin, type Env, googleSignInEnabled } from "../../../config/env.js";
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
 * Better Auth configuration (ADR-011): passwordless email OTP, plus "Continue with Google" when its keys are set
 * (ADR-045); sessions in Postgres, DB-backed rate limiting; browsers use cookies, the mobile app a signed bearer
 * token. Phone OTP is added once DLT registration exists (OD-06).
 */
export function createAuth({ env, db, email, onUserCreated }: AuthDeps) {
  return betterAuth({
    appName: "Mandir Darshan Seva",
    // Better Auth routes by the path of baseURL, so it gets the origin only (requests arrive at /v1/auth/*).
    // The public address, which may include the website's /backend pass-through, is used for Google's
    // redirect address instead (ADR-045).
    baseURL: authOrigin(env),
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
    // Google asks only for the basic sign-in scopes (openid, email, profile): we keep the name and the email,
    // never the photo. Google's tokens are not kept either (see the account hook below): we never call Google APIs.
    socialProviders: googleSignInEnabled(env)
      ? {
          google: {
            redirectURI: `${authBaseUrl(env)}/v1/auth/callback/google`,
            clientId: env.GOOGLE_CLIENT_ID!,
            clientSecret: env.GOOGLE_CLIENT_SECRET!,
            scope: ["openid", "email", "profile"],
            disableDefaultScope: true,
            prompt: "select_account",
            mapProfileToUser: () => ({ image: undefined }),
          },
        }
      : {},
    account: {
      // A Google login with the same (Google-verified) email opens the existing account and its bookings.
      accountLinking: { enabled: true, trustedProviders: ["google"], allowDifferentEmails: false },
    },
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
        // Google sign-in gets the same per-IP budget as code sign-in (Better Auth's default is 3 per 10 s).
        "/sign-in/social": { window: 60, max: env.AUTH_SIGNINS_PER_MINUTE },
        "/callback/*": { window: 60, max: env.AUTH_SIGNINS_PER_MINUTE },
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
      account: {
        create: {
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null, scope: null },
          }),
        },
        update: {
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
      },
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, email: user.email.toLowerCase(), name: user.name ?? "", image: null },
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
