import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests across web, console and API.
 * Requires PostgreSQL + PostGIS and Valkey/Redis running, and all apps built (`pnpm build`).
 * Set PW_CHANNEL=chrome to use a locally installed Chrome instead of Playwright's Chromium.
 */
const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://mds:mds@localhost:5432/mds_dev";
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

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
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "pnpm --filter @mds/api db:migrate && pnpm --filter @mds/api start",
      url: "http://localhost:4000/v1/health/live",
      env: { DATABASE_URL, REDIS_URL, NODE_ENV: "production", LOG_LEVEL: "warn", PORT: "4000" },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "pnpm --filter @mds/web start",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "pnpm --filter @mds/console start",
      url: "http://localhost:3001",
      reuseExistingServer: !process.env.CI,
    },
  ],
});
