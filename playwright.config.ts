import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests across web, console and API.
 * Requires PostgreSQL + PostGIS and Valkey/Redis running, and all apps built (`pnpm build`).
 * Set PW_CHANNEL=chrome to use a locally installed Chrome instead of Playwright's Chromium.
 */
const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://mds:mds@localhost:5432/mds_dev";
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
/** Shared by the API (caller) and the website (receiver) of cache revalidation; test-only value. */
const REVALIDATE_SECRET = "e2e-revalidate-e2e-revalidate-e2e-0001";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    trace: "retain-on-failure",
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  timeout: 60_000,
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testIgnore: /console-m1|catalog-m2|schedule-m3|booking-m4|checkin-m5|crowd-m6|quality-m7|release-m8/,
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @mds/api db:migrate && pnpm --filter @mds/api start",
      url: "http://localhost:4000/v1/health/live",
      env: {
        DATABASE_URL,
        REDIS_URL,
        // E2E uses the captured-email transport (test-only; forbidden in production by env validation).
        NODE_ENV: "test",
        LOG_LEVEL: "warn",
        PORT: "4000",
        AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-000001",
        EMAIL_TRANSPORT: "capture",
        AUTH_OTP_SENDS_PER_MINUTE: "100",
        AUTH_SIGNINS_PER_MINUTE: "100",
        RUN_OUTBOX_WORKER: "true",
        OUTBOX_POLL_MS: "200",
        HOLD_SWEEP_MS: "2000",
        CONSOLE_URL: "http://localhost:3001",
        WEB_URL: "http://localhost:3000",
        WEB_REVALIDATE_SECRET: REVALIDATE_SECRET,
      },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "pnpm --filter @mds/web start",
      url: "http://localhost:3000",
      env: { REVALIDATE_SECRET, API_INTERNAL_URL: "http://localhost:4000" },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "pnpm --filter @mds/console start",
      url: "http://localhost:3001",
      reuseExistingServer: !process.env.CI,
    },
  ],
});
