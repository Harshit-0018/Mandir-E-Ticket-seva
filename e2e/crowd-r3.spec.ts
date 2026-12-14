import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { API, CONSOLE, DATABASE_URL, expectAccessible, freshPage, signInViaUi, uniq, WEB } from "./helpers";

const SLUG = "demo-ganesh-mandir-pune";
const cliEnv = {
  ...process.env,
  DATABASE_URL,
  NODE_ENV: "test",
  LOG_LEVEL: "warn",
  AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-000001",
  EMAIL_TRANSPORT: "capture",
};

test.beforeAll(() => {
  // As in deployment: demo temples and the calendar are loaded, then the Python forecaster runs (ADR-042).
  for (const cli of ["seed-demo", "seed-festivals"]) {
    execFileSync("node", [`apps/api/dist/cli/${cli}.main.js`], { env: cliEnv });
  }
  execFileSync(
    "uv",
    ["run", "python", "-m", "mds_intelligence.forecast.job", "--horizon-days", "14", "--temple", SLUG],
    { cwd: "services/intelligence", env: { ...process.env, DATABASE_URL }, stdio: "pipe" },
  );
});

test("R4: the temple page shows the simple crowd forecast, labelled, in English and Hindi", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  await page.goto(`${WEB}/temples/${SLUG}?tab=crowd`);
  const fc = page.getByRole("region", { name: "Crowd forecast" });
  await expect(fc.getByRole("heading", { name: "Crowd forecast" })).toBeVisible();
  // Demo data is labelled, everywhere.
  await expect(fc).toContainText("This is a demo temple: every crowd value here is simulated.");
  await expect(fc.getByTestId("outlook-best")).toContainText(/\d{1,2}:00 [AP]M – \d{1,2}:00 [AP]M/);
  // Levels are always written out, never colour alone.
  await expect(fc.getByTestId("outlook-now").locator("[data-level]")).toContainText(
    /Low crowd|Moderate crowd|High crowd|Very high crowd/,
  );
  expect(await fc.locator("[data-hour]").count()).toBeGreaterThan(8);

  // Another day: the button is selected and the chart follows it.
  const days = fc.getByRole("group", { name: "Next seven days" }).getByRole("button");
  expect(await days.count()).toBe(7);
  await days.nth(2).click();
  await expect(days.nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(fc.getByRole("heading", { name: /^Crowd by hour: \d+ / })).toBeVisible();
  await fc.getByText("How we know this").click();
  await expect(fc).toContainText(/our forecast, updated \d+ /);
  await expect(fc).toContainText("does not guarantee immediate entry");
  await expect(fc.getByRole("link", { name: "View darshan availability" })).toBeVisible();
  await expectAccessible(page);
  // Nothing in the forecast widens the page on a phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

  await page.goto(`${WEB}/hi/temples/${SLUG}?tab=crowd`);
  const hi = page.getByRole("region", { name: "भीड़ का पूर्वानुमान" });
  await expect(hi.getByTestId("outlook-now")).toContainText("अभी की भीड़");
});

test("R3: a crowd report turns into a live Red alert for devotees, and staff see and acknowledge it", async ({
  browser,
}) => {
  test.skip(test.info().project.name === "mobile", "Console journeys run at desktop size");
  test.setTimeout(150_000);
  const adminEmail = uniq("r3admin");
  execFileSync("node", ["apps/api/dist/cli/demo-access.main.js", adminEmail], { env: cliEnv });

  const admin = await freshPage(browser);
  await admin.goto(`${CONSOLE}/`);
  await signInViaUi(admin, adminEmail);
  await expect
    .poll(async () => (await admin.request.get(`${API}/v1/me`)).status(), { timeout: 15_000 })
    .toBe(200);
  const me = await (await admin.request.get(`${API}/v1/me`)).json();
  const templeId = (me.memberships as { templeId: string; templeSlug: string }[]).find(
    (m) => m.templeSlug === SLUG,
  )!.templeId;

  // Staff report a very long wait for the whole temple.
  await admin.goto(`${CONSOLE}/temples/${templeId}/crowd`);
  await admin.getByLabel("What are you reporting?").selectOption("WAIT_MINUTES");
  await admin.getByLabel("Value").fill("240");
  await admin.getByRole("button", { name: "Record", exact: true }).click();

  // The worker raises the alert on its next pass; the devotee's page updates live.
  const web = await freshPage(browser);
  await web.goto(`${WEB}/temples/${SLUG}?tab=crowd`);
  const alert = web.locator('[data-alert-kind="CROWD_RISING"][data-vigilance="RED"]');
  await expect(alert).toBeVisible({ timeout: 100_000 });
  await expect(alert).toContainText("Red: Extremely crowded: consider another time");
  await expect(alert).toContainText("Crowd rising at the temple");
  await expect(alert).toContainText("Simulated demo data");
  await expect(web.getByTestId("outlook-now").locator("[data-level]")).toHaveAttribute(
    "data-level",
    "VERY_HIGH",
  );
  await expectAccessible(web);

  // Staff see it on Today and mark it as seen.
  await admin.goto(`${CONSOLE}/temples/${templeId}/today`);
  const row = admin.locator('[data-alert-kind="CROWD_RISING"]').first();
  await expect(row).toContainText("Red: Extremely crowded");
  await row.getByRole("button", { name: "Mark as seen" }).click();
  await expect(row).toContainText(`Seen by ${adminEmail}`);
  await expectAccessible(admin);

  // The crowd page has the forecast, its measured accuracy and the counter-device keys.
  await admin.goto(`${CONSOLE}/temples/${templeId}/crowd`);
  await expect(admin.getByRole("heading", { name: "Forecast for the next 14 days" })).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Forecast accuracy (model monitoring)" })).toBeVisible();
  await expect(admin.getByRole("cell", { name: /Forecast written/ }).first()).toBeVisible();
  await admin.getByLabel("Device name").fill("North turnstile");
  await admin.getByRole("button", { name: "Create key" }).click();
  const key = (await admin.getByTestId("counter-key").textContent())!.trim();
  expect(key).toMatch(/^mdsck_/);
  const ingest = await admin.request.post(`${API}/v1/ingest/crowd`, {
    headers: { authorization: `Bearer ${key}` },
    data: { observations: [{ metric: "QUEUE_LENGTH", value: 120 }] },
  });
  expect(ingest.status()).toBe(202);
  await admin.reload();
  await expect(admin.getByText(/North turnstile/).first()).toBeVisible();
  await expect(admin.getByText(/Last reading/).first()).toBeVisible();
  await expectAccessible(admin);
});
