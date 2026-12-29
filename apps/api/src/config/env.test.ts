import { describe, expect, it } from "vitest";
import {
  assertDemoSetupAllowed,
  authBaseUrl,
  googleSignInEnabled,
  paymentsEnabled,
  whatsappEnabled,
  normalizeRedisUrl,
  parseEnv,
} from "./env.js";

/** Not a real key (built at runtime so secret scanners do not flag the test). */
const FAKE_KEY = ["fake", "brevo", "key", "for", "tests"].join("-");

const valid = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  REDIS_URL: "redis://localhost:6379",
  AUTH_SECRET: "x".repeat(32),
};

describe("parseEnv", () => {
  it("rejects mixed deployment modes and unsafe query budgets", () => {
    expect(() => parseEnv({ ...valid, DEPLOYMENT_STAGE: "production" })).toThrow(/DEPLOYMENT_STAGE/);
    expect(() => parseEnv({ ...valid, DEPLOYMENT_STAGE: "staging" })).toThrow(/DEPLOYMENT_STAGE/);
    expect(() => parseEnv({ ...valid, DB_TENANT_LOCK_MS: "15000" })).toThrow(/DB_TENANT_LOCK_MS/);
    expect(() => parseEnv({ ...valid, DB_TENANT_STATEMENT_MS: "0" })).toThrow(/DB_TENANT_STATEMENT_MS/);
    expect(parseEnv({ ...valid, DEPLOYMENT_STAGE: "development" }).DB_TENANT_LOCK_MS).toBe(3000);
  });
  it("requires explicit staging for hosted demo provisioning", () => {
    for (const stage of [undefined, "production", "development", "typo"]) {
      expect(() => assertDemoSetupAllowed({ NODE_ENV: "production", DEPLOYMENT_STAGE: stage })).toThrow();
    }
    expect(() => assertDemoSetupAllowed({ DEPLOYMENT_STAGE: "production" })).toThrow();
    expect(() =>
      assertDemoSetupAllowed({ NODE_ENV: "production", DEPLOYMENT_STAGE: "staging" }),
    ).not.toThrow();
    expect(() => assertDemoSetupAllowed({ NODE_ENV: "test" })).not.toThrow();
  });
  it("applies defaults", () => {
    const env = parseEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe("development");
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:3000", "http://localhost:3001"]);
    expect(env.OPENAPI_UI).toBe(true);
  });

  it("rejects a missing or non-postgres DATABASE_URL", () => {
    expect(() => parseEnv({ REDIS_URL: valid.REDIS_URL })).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ ...valid, DATABASE_URL: "mysql://x/y" })).toThrow(/DATABASE_URL/);
  });

  it("requires a strong AUTH_SECRET", () => {
    expect(() => parseEnv({ ...valid, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
  });

  it("refuses non-SMTP email, disabled rate limits or a missing pass-signing key in production", () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: "production" })).toThrow(/EMAIL_TRANSPORT/);
    const prod = {
      ...valid,
      NODE_ENV: "production",
      EMAIL_TRANSPORT: "smtp",
      SMTP_URL: "smtp://mail:25",
      TICKET_SIGNING_KEY: "A".repeat(43),
      TICKET_KEY_ID: "k2026-test",
      API_RATE_LIMIT: "true",
    };
    expect(parseEnv(prod).EMAIL_TRANSPORT).toBe("smtp");
    expect(() => parseEnv({ ...prod, TICKET_SIGNING_KEY: undefined })).toThrow(/TICKET_SIGNING_KEY/);
    expect(() => parseEnv({ ...prod, AUTH_RATE_LIMIT: "false" })).toThrow(/AUTH_RATE_LIMIT/);
    expect(() => parseEnv({ ...prod, API_RATE_LIMIT: "false" })).toThrow(/API_RATE_LIMIT/);
  });

  it("requires SMTP_URL for the smtp transport", () => {
    expect(() => parseEnv({ ...valid, EMAIL_TRANSPORT: "smtp" })).toThrow(/SMTP_URL/);
  });

  it("rejects an invalid port", () => {
    expect(() => parseEnv({ ...valid, PORT: "70000" })).toThrow(/PORT/);
  });

  it("accepts the review-site settings (Gmail SMTP with an encoded app password, internal website URL)", () => {
    const env = parseEnv({
      ...valid,
      NODE_ENV: "production",
      EMAIL_TRANSPORT: "smtp",
      SMTP_URL: "smtps://mds.review%40gmail.com:abcdefghijklmnop@smtp.gmail.com:465",
      TICKET_SIGNING_KEY: "A".repeat(43),
      TICKET_KEY_ID: "k20261203-abc123",
      API_RATE_LIMIT: "true",
      WEB_INTERNAL_URL: "http://web:3000",
      CORS_ORIGINS: "https://mds.duckdns.org,https://console.mds.duckdns.org",
    });
    expect(env.WEB_INTERNAL_URL).toBe("http://web:3000");
    expect(env.CORS_ORIGINS).toEqual(["https://mds.duckdns.org", "https://console.mds.duckdns.org"]);
    expect(() => parseEnv({ ...valid, WEB_INTERNAL_URL: "not a url" })).toThrow(/WEB_INTERNAL_URL/);
  });

  it("accepts the free-hosting settings (Brevo over HTTPS, a dashboard-generated signing secret)", () => {
    const base = {
      ...valid,
      NODE_ENV: "production",
      EMAIL_TRANSPORT: "brevo",
      TICKET_KEY_ID: "render-1",
      API_RATE_LIMIT: "true",
    };
    expect(() => parseEnv({ ...base, TICKET_SIGNING_KEY: "A".repeat(43) })).toThrow(/BREVO_API_KEY/);
    const generated = "a-dashboard-generated-secret+".repeat(2) + "=";
    const env = parseEnv({
      ...base,
      BREVO_API_KEY: FAKE_KEY,
      TICKET_SIGNING_KEY: generated,
    });
    // Any long random secret becomes a stable 32-byte seed (base64url, 43 characters).
    expect(env.TICKET_SIGNING_KEY).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(
      parseEnv({ ...base, BREVO_API_KEY: FAKE_KEY, TICKET_SIGNING_KEY: generated }).TICKET_SIGNING_KEY,
    ).toBe(env.TICKET_SIGNING_KEY);
    // A keygen seed is used as it is.
    expect(
      parseEnv({ ...base, BREVO_API_KEY: FAKE_KEY, TICKET_SIGNING_KEY: "B".repeat(43) }).TICKET_SIGNING_KEY,
    ).toBe("B".repeat(43));
    expect(() => parseEnv({ ...base, BREVO_API_KEY: FAKE_KEY, TICKET_SIGNING_KEY: "short" })).toThrow(
      /TICKET_SIGNING_KEY/,
    );
  });

  it("cleans up a pasted cache command into a TLS URL", () => {
    const pasted = "redis://redis-cli --tls -u redis://default:pw@example-1.upstash.io:6379";
    expect(normalizeRedisUrl(pasted)).toBe("rediss://default:pw@example-1.upstash.io:6379");
    expect(normalizeRedisUrl(" redis://localhost:6379 ")).toBe("redis://localhost:6379");
    expect(normalizeRedisUrl("rediss://default:pw@x.upstash.io:6379")).toBe(
      "rediss://default:pw@x.upstash.io:6379",
    );
    expect(parseEnv({ ...valid, REDIS_URL: pasted }).REDIS_URL).toBe(
      "rediss://default:pw@example-1.upstash.io:6379",
    );
  });

  it("turns Google sign-in on only with both keys (ADR-045)", () => {
    expect(googleSignInEnabled(parseEnv(valid))).toBe(false);
    expect(googleSignInEnabled(parseEnv({ ...valid, GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" }))).toBe(
      false,
    );
    const id = ["123", "abc.apps.googleusercontent.com"].join("-");
    const secret = ["not", "a", "real", "secret"].join("-");
    expect(
      googleSignInEnabled(parseEnv({ ...valid, GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret })),
    ).toBe(true);
    expect(() => parseEnv({ ...valid, GOOGLE_CLIENT_ID: id })).toThrow(/GOOGLE_CLIENT_SECRET/);
  });

  it("puts sign-in links on the website's pass-through in production unless told otherwise", () => {
    expect(authBaseUrl(parseEnv(valid))).toBe("http://localhost:4000");
    expect(
      authBaseUrl({ NODE_ENV: "production", WEB_URL: "https://mds.vercel.app/", AUTH_BASE_URL: undefined }),
    ).toBe("https://mds.vercel.app/backend");
    expect(
      authBaseUrl({ NODE_ENV: "production", WEB_URL: "https://x", AUTH_BASE_URL: "https://api.example.in/" }),
    ).toBe("https://api.example.in");
  });

  it("accepts Razorpay test keys only, all three or none (ADR-047)", () => {
    const keys = {
      RAZORPAY_KEY_ID: "rzp_test_ABC123",
      RAZORPAY_KEY_SECRET: "secret-value-123",
      RAZORPAY_WEBHOOK_SECRET: "webhook-secret-1",
    };
    expect(paymentsEnabled(parseEnv({ ...valid }))).toBe(false);
    expect(paymentsEnabled(parseEnv({ ...valid, ...keys }))).toBe(true);
    expect(() => parseEnv({ ...valid, ...keys, RAZORPAY_KEY_ID: "rzp_live_ABC123" })).toThrow(/test keys/);
    expect(() => parseEnv({ ...valid, RAZORPAY_KEY_ID: keys.RAZORPAY_KEY_ID })).toThrow(/together/);
  });

  it("turns WhatsApp on only with all four settings (ADR-048)", () => {
    const keys = {
      WHATSAPP_ACCESS_TOKEN: "EAAG-token-value",
      WHATSAPP_PHONE_NUMBER_ID: "123456789012345",
      WHATSAPP_APP_SECRET: "app-secret-value",
      WHATSAPP_VERIFY_TOKEN: "verify-token-1",
    };
    expect(whatsappEnabled(parseEnv({ ...valid }))).toBe(false);
    expect(whatsappEnabled(parseEnv({ ...valid, ...keys }))).toBe(true);
    expect(() => parseEnv({ ...valid, WHATSAPP_ACCESS_TOKEN: keys.WHATSAPP_ACCESS_TOKEN })).toThrow(
      /together/,
    );
    expect(() => parseEnv({ ...valid, ...keys, WHATSAPP_PHONE_NUMBER_ID: "not-a-number" })).toThrow();
  });
});
