import { createHash } from "node:crypto";
import { z } from "zod";

/**
 * Accepts what people paste from a cache dashboard: a bare URL, or a whole `redis-cli --tls -u <url>`
 * command. Uses the last redis(s):// URL in the text, and TLS (rediss://) when the command asked for it
 * or the host is Upstash (which requires TLS).
 */
export function normalizeRedisUrl(raw: string): string {
  const urls = raw.trim().match(/rediss?:\/\/[^\s'"]+/g);
  if (!urls?.length) return raw.trim();
  let url = urls[urls.length - 1]!;
  if (url.startsWith("redis://") && (/--tls\b/.test(raw) || /\.upstash\.io(:\d+)?(\/|$)/.test(url))) {
    url = `rediss://${url.slice("redis://".length)}`;
  }
  return url;
}

/** Environment contract for the API. Validated once at startup; the process exits on invalid config. */
const bool = (def: "true" | "false") =>
  z
    .enum(["true", "false"])
    .default(def)
    .transform((v) => v === "true");

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DEPLOYMENT_STAGE: z.enum(["development", "staging", "production"]).optional(),
    DB_TENANT_STATEMENT_MS: z.coerce.number().int().min(1000).max(120000).default(15000),
    DB_TENANT_LOCK_MS: z.coerce.number().int().min(100).max(30000).default(3000),
    DB_SLOW_SCOPE_MS: z.coerce.number().int().min(100).max(60000).default(1500),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.preprocess(
      (v) => (typeof v === "string" ? normalizeRedisUrl(v) : v),
      z.url({ protocol: /^rediss?$/ }),
    ),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    CORS_ORIGINS: z
      .string()
      .default("http://localhost:3000,http://localhost:3001")
      .transform((s) =>
        s
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    APP_VERSION: z.string().default("0.1.0"),
    /** Optional error reporting (ADR-043); read directly by infra/monitoring/error-reporting.ts. */
    SENTRY_DSN: z.url().optional(),
    SENTRY_ENVIRONMENT: z.string().optional(),
    OPENAPI_UI: bool("true"),

    // Authentication (ADR-011)
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
    /**
     * Public address browsers use for /v1/auth (sign-in links, Google's return address). Defaults to
     * <WEB_URL>/backend in production (the website's pass-through, ADR-038) and http://localhost:4000 otherwise.
     */
    AUTH_BASE_URL: z.url().optional(),
    /** "Continue with Google" (ADR-045): both set, or neither (the button stays hidden). */
    GOOGLE_CLIENT_ID: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().min(10).optional()),
    /** WhatsApp Cloud API (ADR-048): all four or none; off without them. */
    WHATSAPP_ACCESS_TOKEN: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().trim().min(8).optional(),
    ),
    WHATSAPP_PHONE_NUMBER_ID: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z
        .string()
        .regex(/^\d{5,30}$/)
        .optional(),
    ),
    WHATSAPP_APP_SECRET: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().min(8).optional()),
    WHATSAPP_VERIFY_TOKEN: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().trim().min(8).optional(),
    ),
    WHATSAPP_GRAPH_VERSION: z
      .string()
      .regex(/^v\d+\.\d+$/)
      .default("v23.0"),
    /** Razorpay (ADR-047): test keys only (rzp_test_…); live keys need founder approval. All three or none. */
    RAZORPAY_KEY_ID: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z
        .string()
        .trim()
        .regex(/^rzp_test_[A-Za-z0-9]+$/, "Only Razorpay test keys (rzp_test_…) are allowed for now")
        .optional(),
    ),
    RAZORPAY_KEY_SECRET: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().trim().min(10).optional(),
    ),
    RAZORPAY_WEBHOOK_SECRET: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().trim().min(10).optional(),
    ),
    /** How long a hold is kept once the person starts paying. */
    PAYMENT_HOLD_SECONDS: z.coerce.number().int().min(300).max(3600).default(900),
    GOOGLE_CLIENT_SECRET: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().trim().min(10).optional(),
    ),
    AUTH_RATE_LIMIT: bool("true"),
    /** Per-IP limit for the whole API (M8). Required in production; off by default for tests and dev. */
    API_RATE_LIMIT: bool("false"),
    API_READS_PER_MINUTE: z.coerce.number().int().positive().default(1200),
    API_WRITES_PER_MINUTE: z.coerce.number().int().positive().default(240),
    AUTH_OTP_SENDS_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(3),
    AUTH_SIGNINS_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(10),

    // Email (ADR-020): smtp (Mailpit locally, Resend SMTP in staging), log (dev only), capture (tests only)
    EMAIL_TRANSPORT: z.enum(["smtp", "brevo", "log", "capture"]).default("log"),
    /** Brevo API key (EMAIL_TRANSPORT=brevo): email over HTTPS where SMTP ports are blocked. */
    BREVO_API_KEY: z.string().min(20).optional(),
    SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
    EMAIL_FROM: z.string().default("Mandir Darshan Seva <no-reply@localhost>"),

    // Push notifications (ADR-041): expo (Expo's free push service), log, capture (tests), off.
    // Unset: expo in production, log elsewhere.
    PUSH_TRANSPORT: z.enum(["expo", "log", "capture", "off"]).optional(),
    /** Optional Expo access token for "enhanced push security" (only our server may send to our tokens). */
    EXPO_ACCESS_TOKEN: z.string().min(20).optional(),

    // Links placed in emails
    CONSOLE_URL: z.url().default("http://localhost:3001"),
    WEB_URL: z.url().default("http://localhost:3000"),
    /** Shared with the website's /api/revalidate route; unset = no on-demand refresh (pages still revalidate hourly). */
    WEB_REVALIDATE_SECRET: z.string().min(32).optional(),
    /** Server-to-server address of the website (e.g. http://web:3000 inside Docker); defaults to WEB_URL. */
    WEB_INTERNAL_URL: z.url().optional(),

    // Worker
    OUTBOX_POLL_MS: z.coerce.number().int().min(100).max(60_000).default(1000),
    /** Run background jobs (outbox delivery + slot-window sweeper) inside the API process (single-server deployments, local dev, E2E). */
    RUN_OUTBOX_WORKER: bool("false"),
    /** How often the worker extends slot windows; it catches up on start and after downtime. */
    /**
     * Pass-signing key (ADR-016): base64url of a 32-byte Ed25519 seed, from a secrets manager. Generate with
     * `pnpm --filter @mds/api ticket:keygen`. Required in production; development and tests use a temporary key.
     */
    TICKET_SIGNING_KEY: z
      .string()
      .min(32, "At least 32 characters")
      // base64url seed from ticket:keygen as is; any other long random secret (e.g. generated by a hosting
      // dashboard) is turned into a seed with SHA-256, so it stays stable across restarts.
      .transform((s) =>
        /^[A-Za-z0-9_-]{43}$/.test(s) ? s : createHash("sha256").update(s).digest("base64url"),
      )
      .optional(),
    /** Key id published in each pass footer; change it whenever the key changes. */
    TICKET_KEY_ID: z
      .string()
      .regex(/^[A-Za-z0-9_-]{4,40}$/)
      .optional(),
    /** PostgreSQL connections per process. */
    DB_POOL_MAX: z.coerce.number().int().min(2).max(100).default(10),
    /** How long a booking hold reserves places before they return to availability. */
    HOLD_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
    /** How long places offered from the waitlist stay held for the devotee (R2). */
    WAITLIST_OFFER_SECONDS: z.coerce.number().int().min(300).max(7200).default(1800),
    /** How often the worker releases expired holds; public availability lags by at most this long (capacity checks expire holds immediately). */
    HOLD_SWEEP_MS: z.coerce.number().int().min(1000).max(600_000).default(15_000),
    SCHEDULE_SWEEP_MS: z.coerce.number().int().min(10_000).max(86_400_000).default(300_000),
    /** How often the worker runs crowd jobs (live demo simulation; partitions and patterns hourly). */
    /** Minimum gap between heartbeat writes per job (0 = every run). 60 s on hosted caches that count commands. */
    HEARTBEAT_MIN_MS: z.coerce.number().int().min(0).max(600_000).default(0),
    CROWD_SWEEP_MS: z.coerce.number().int().min(5_000).max(3_600_000).default(60_000),
    /**
     * Free hosting (ADR-058): the API pings its own public address every 10 minutes so the host does not
     * put it to sleep. On Render the address comes from RENDER_EXTERNAL_URL; production only.
     */
    REVIEW_IDLE: bool("true"),
    KEEP_AWAKE: bool("true"),
    NARAD_AI_FREE_ONLY: bool("false"),
    CLOUDFLARE_ACCOUNT_ID: z
      .string()
      .regex(/^[a-f0-9]{32}$/i)
      .optional(),
    CLOUDFLARE_AI_TOKEN: z.string().trim().min(20).optional(),
    NARAD_AI_DAILY_LIMIT: z.coerce.number().int().min(1).max(100).default(50),
    KEEP_AWAKE_URL: z.url().optional(),
    /** Set by Render to the service's public address. */
    RENDER_EXTERNAL_URL: z.url().optional(),
    /**
     * Optional GitHub token (fine-grained, this repository, Actions: read and write). When set, the API starts
     * the hourly crowd forecast workflow itself whenever the last forecast is over an hour old, because
     * GitHub's own schedule often skips runs (ADR-058).
     */
    FORECAST_DISPATCH_TOKEN: z.string().min(20).optional(),
    FORECAST_DISPATCH_REPO: z
      .string()
      .regex(/^[\w.-]+\/[\w.-]+$/)
      .default("Harshit-0018/Mandir-E-Ticket-seva"),
  })
  .superRefine((env, ctx) => {
    if (
      env.DEPLOYMENT_STAGE &&
      (env.DEPLOYMENT_STAGE === "development") === (env.NODE_ENV === "production")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["DEPLOYMENT_STAGE"],
        message:
          "Hosted stages require NODE_ENV=production and local development must not use production mode",
      });
    }
    if (env.DB_TENANT_LOCK_MS >= env.DB_TENANT_STATEMENT_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["DB_TENANT_LOCK_MS"],
        message: "Lock timeout must be below statement timeout",
      });
    }
    if (env.EMAIL_TRANSPORT === "smtp" && !env.SMTP_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_URL"],
        message: "SMTP_URL is required when EMAIL_TRANSPORT=smtp",
      });
    }
    if (env.EMAIL_TRANSPORT === "brevo" && !env.BREVO_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["BREVO_API_KEY"],
        message: "BREVO_API_KEY is required when EMAIL_TRANSPORT=brevo",
      });
    }
    if (env.NODE_ENV === "production" && env.EMAIL_TRANSPORT !== "smtp" && env.EMAIL_TRANSPORT !== "brevo") {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_TRANSPORT"],
        message:
          "Production must send real email (EMAIL_TRANSPORT=smtp or brevo); log/capture would expose OTPs",
      });
    }
    if (env.NODE_ENV === "production" && env.PUSH_TRANSPORT === "capture") {
      ctx.addIssue({
        code: "custom",
        path: ["PUSH_TRANSPORT"],
        message: "PUSH_TRANSPORT=capture is for tests only",
      });
    }
    if (env.NODE_ENV === "production" && (!env.TICKET_SIGNING_KEY || !env.TICKET_KEY_ID)) {
      ctx.addIssue({
        code: "custom",
        path: ["TICKET_SIGNING_KEY"],
        message: "Production needs a persistent pass-signing key (TICKET_SIGNING_KEY and TICKET_KEY_ID)",
      });
    }
    if (env.TICKET_SIGNING_KEY && !env.TICKET_KEY_ID) {
      ctx.addIssue({
        code: "custom",
        path: ["TICKET_KEY_ID"],
        message: "Set a key id for TICKET_SIGNING_KEY",
      });
    }
    const wa = [
      env.WHATSAPP_ACCESS_TOKEN,
      env.WHATSAPP_PHONE_NUMBER_ID,
      env.WHATSAPP_APP_SECRET,
      env.WHATSAPP_VERIFY_TOKEN,
    ].filter(Boolean).length;
    if (wa !== 0 && wa !== 4) {
      ctx.addIssue({
        code: "custom",
        path: ["WHATSAPP_ACCESS_TOKEN"],
        message:
          "Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET and WHATSAPP_VERIFY_TOKEN together, or none",
      });
    }
    const rzp = [env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET].filter(
      Boolean,
    ).length;
    if (rzp !== 0 && rzp !== 3) {
      ctx.addIssue({
        code: "custom",
        path: ["RAZORPAY_KEY_ID"],
        message: "Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET together, or none",
      });
    }
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: [env.GOOGLE_CLIENT_ID ? "GOOGLE_CLIENT_SECRET" : "GOOGLE_CLIENT_ID"],
        message: "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither",
      });
    }
    if (env.NODE_ENV === "production" && !env.AUTH_RATE_LIMIT) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_RATE_LIMIT"],
        message: "Rate limiting cannot be disabled in production",
      });
    }
    if (env.NODE_ENV === "production" && !env.API_RATE_LIMIT) {
      ctx.addIssue({
        code: "custom",
        path: ["API_RATE_LIMIT"],
        message: "Set API_RATE_LIMIT=true in production",
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

/** Where browsers reach /v1/auth (see AUTH_BASE_URL). */
export function authBaseUrl(env: Pick<Env, "AUTH_BASE_URL" | "NODE_ENV" | "WEB_URL">): string {
  if (env.AUTH_BASE_URL) return env.AUTH_BASE_URL.replace(/\/+$/, "");
  return env.NODE_ENV === "production"
    ? `${env.WEB_URL.replace(/\/+$/, "")}/backend`
    : "http://localhost:4000";
}

/** Origin of the public auth address: what Better Auth gets as baseURL (it routes by baseURL's path). */
export function authOrigin(env: Pick<Env, "AUTH_BASE_URL" | "NODE_ENV" | "WEB_URL">): string {
  return new URL(authBaseUrl(env)).origin;
}

export const whatsappEnabled = (
  env: Pick<
    Env,
    "WHATSAPP_ACCESS_TOKEN" | "WHATSAPP_PHONE_NUMBER_ID" | "WHATSAPP_APP_SECRET" | "WHATSAPP_VERIFY_TOKEN"
  >,
): boolean =>
  Boolean(
    env.WHATSAPP_ACCESS_TOKEN &&
    env.WHATSAPP_PHONE_NUMBER_ID &&
    env.WHATSAPP_APP_SECRET &&
    env.WHATSAPP_VERIFY_TOKEN,
  );

export const paymentsEnabled = (
  env: Pick<Env, "RAZORPAY_KEY_ID" | "RAZORPAY_KEY_SECRET" | "RAZORPAY_WEBHOOK_SECRET">,
): boolean => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);

export const googleSignInEnabled = (env: Pick<Env, "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET">): boolean =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}

/** Explicit staging or local development only. Hosted processes default to production. */
export function assertDemoSetupAllowed(raw: Record<string, string | undefined>): void {
  const stage = raw.DEPLOYMENT_STAGE;
  if (
    raw.NODE_ENV === "production"
      ? stage === "staging"
      : (!stage || stage === "development") &&
        ["test", "development", undefined].includes(raw.NODE_ENV) &&
        !raw.RENDER
  )
    return;
  throw new Error("Demo setup requires local development/test or explicit staging");
}
