import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.js";

const valid = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  REDIS_URL: "redis://localhost:6379",
  AUTH_SECRET: "x".repeat(32),
};

describe("parseEnv", () => {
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
});
