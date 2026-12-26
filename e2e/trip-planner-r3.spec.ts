import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { DATABASE_URL, WEB, expectAccessible, freshPage, mainNav } from "./helpers";

test.beforeAll(() => {
  // Demo temples (with simulated crowd history and schedules) and the festival calendar, as the deploy loads them.
  for (const cli of ["seed-demo", "seed-festivals"]) {
    execFileSync("node", [`apps/api/dist/cli/${cli}.main.js`], {
      env: {
        ...process.env,
        DATABASE_URL,
        NODE_ENV: "test",
        LOG_LEVEL: "warn",
        AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-000001",
        EMAIL_TRANSPORT: "capture",
      },
    });
  }
});

const tomorrow = () => new Date(Date.now() + 330 * 60_000 + 86_400_000).toISOString().slice(0, 10);

test("R3: trip planner — pick temples and dates, get a day-by-day plan with honest labels and booking", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  await page.goto(WEB);
  await (await mainNav(page)).getByRole("link", { name: "Trip planner" }).click();
  await expect(page.getByRole("heading", { name: "Smart Darshan Planner", level: 1 })).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel("Find a temple").fill("Varanasi");
  await page.getByRole("checkbox", { name: /Demo Shiva Temple, Varanasi/ }).check();
  await page.getByLabel("Find a temple").fill("Pune");
  await page.getByRole("checkbox", { name: /Demo Ganesh Mandir, Pune/ }).check();
  await expect(page.getByText("2 of 5 chosen")).toBeVisible();
  await page.getByLabel("Start date").fill(tomorrow());
  await page.getByLabel("Travellers", { exact: true }).fill("2");
  await page.getByLabel("What matters most?").selectOption("relaxed");
  await page.getByRole("button", { name: "Plan my trip" }).click();

  const plan = page.getByTestId("trip-plan");
  await expect(page).toHaveURL(/pace=relaxed/);
  await expect(plan.getByText("Suggested arrival").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Print or save PDF" })).toBeVisible();
  await expect(page).toHaveURL(/party=2/);
  await expect(page.getByRole("button", { name: "Update plan" })).toBeVisible();
  await expect(plan.getByRole("heading", { name: "Day 1", level: 3 })).toBeVisible();
  // Pune and Varanasi are far apart: a travel day, with the estimate called rough.
  await expect(plan.getByText("Travel day")).toBeVisible();
  await page.getByRole("button", { name: "Save route on this device" }).click();
  await expect(page.getByText("Saved to My Yatra")).toBeVisible();
  await expect(plan.getByText(/rough estimates/)).toBeVisible();
  // Crowd hours for demo temples are simulated and say so.
  await expect(plan.getByText("Simulated demo data").first()).toBeVisible();
  await expect(plan.getByText(/is a fictional demo temple/).first()).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel("Finish by (IST)").fill("07:00");
  await page.getByRole("button", { name: "Update plan" }).click();
  await expect(plan.getByText(/No visit fits/).first()).toBeVisible();
  await page.getByLabel("Finish by (IST)").fill("18:00");
  await page.getByRole("button", { name: "Update plan" }).click();
  await expect(plan.getByText("Suggested arrival").first()).toBeVisible();

  // Booking a suggested slot opens the normal booking flow.
  await plan
    .getByRole("link", { name: /^Book \d/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/(book\?slot=|sign-in)/);

  // The same plan in Hindi.
  await page.goto(
    `${WEB}/hi/trip-planner?temples=demo-shiva-temple-varanasi,demo-krishna-temple-kochi&from=${tomorrow()}`,
  );
  await expect(page.getByRole("heading", { name: "स्मार्ट दर्शन योजनाकार", level: 1 })).toBeVisible();
  await expect(page.getByTestId("trip-plan").getByRole("heading", { name: "दिन 1" })).toBeVisible();
  await expectAccessible(page);
  await page.close();
});

test("R3: best time to visit — page per temple in English and Hindi, linked from the temple page", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  await page.goto(`${WEB}/temples/demo-shiva-temple-varanasi`);
  await page.getByRole("link", { name: "Best time to visit" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Best time to visit Demo Shiva Temple, Varanasi", level: 1 }),
  ).toBeVisible();
  await expect(page.getByTestId("best-time-lead")).toContainText("weeks of crowd data");
  await expect(page.getByTestId("best-time-lead")).toContainText("Simulated demo data");
  await expect(page.getByRole("table", { name: "Calmest" })).toBeVisible();
  // Fictional temples are kept out of search engines.
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await expectAccessible(page);

  await page.getByRole("link", { name: /Plan a trip with/ }).click();
  await expect(page.getByRole("checkbox", { name: /Demo Shiva Temple, Varanasi/ })).toBeChecked();

  await page.goto(`${WEB}/hi/temples/demo-shiva-temple-varanasi/best-time-to-visit`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("जाने का सबसे अच्छा समय");
  await expectAccessible(page);
  await page.close();
});

test("R3: Narad ji plans a trip from a question and opens the full plan", async ({ browser }) => {
  const page = await freshPage(browser);
  await page.goto(
    `${WEB}/narad?q=${encodeURIComponent("Plan a trip to the Varanasi Shiva temple and the Kochi Krishna temple for 3 days")}`,
  );
  await expect(page.getByText(/-day plan for/)).toBeVisible();
  await page.getByRole("link", { name: "Open the full plan" }).click();
  await expect(page.getByTestId("trip-plan")).toBeVisible();
  await page.close();
});
