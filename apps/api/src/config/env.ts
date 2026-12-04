import { z } from "zod";

/** Environment contract for the API. Validated once at startup; the process exits on invalid config. */
const bool = (def: "true" | "false") =>
  z
    .enum(["true", "false"])
    .default(def)
    .transform((v) => v === "true");

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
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
    OPENAPI_UI: bool("true"),

    // Authentication (ADR-011)
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
    /** Public base URL of this API, e.g. https://api.example.in */
    AUTH_BASE_URL: z.url().default("http://localhost:4000"),
    AUTH_RATE_LIMIT: bool("true"),
    /** Per-IP limit for the whole API (M8). Required in production; off by default for tests and dev. */
    API_RATE_LIMIT: bool("false"),
    API_READS_PER_MINUTE: z.coerce.number().int().positive().default(1200),
    API_WRITES_PER_MINUTE: z.coerce.number().int().positive().default(240),
    AUTH_OTP_SENDS_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(3),
    AUTH_SIGNINS_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(10),

    // Email (ADR-020): smtp (Mailpit locally, Resend SMTP in staging), log (dev only), capture (tests only)
    EMAIL_TRANSPORT: z.enum(["smtp", "log", "capture"]).default("log"),
    SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
    EMAIL_FROM: z.string().default("Mandir Darshan Seva <no-reply@localhost>"),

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
      .regex(/^[A-Za-z0-9_-]{43}$/, "base64url of exactly 32 bytes")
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
    CROWD_SWEEP_MS: z.coerce.number().int().min(5_000).max(3_600_000).default(60_000),
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_TRANSPORT === "smtp" && !env.SMTP_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_URL"],
        message: "SMTP_URL is required when EMAIL_TRANSPORT=smtp",
      });
    }
    if (env.NODE_ENV === "production" && env.EMAIL_TRANSPORT !== "smtp") {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_TRANSPORT"],
        message: "Production must send real email (EMAIL_TRANSPORT=smtp); log/capture would expose OTPs",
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

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}
