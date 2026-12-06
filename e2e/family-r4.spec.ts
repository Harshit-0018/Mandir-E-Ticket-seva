import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { API, DATABASE_URL, expectAccessible, freshPage, latestEmail, uniq, WEB } from "./helpers";

const SLUG = "demo-ganesh-mandir-pune";

test.beforeAll(() => {
  execFileSync("node", ["apps/api/dist/cli/seed-demo.main.js"], {
    env: {
      ...process.env,
      DATABASE_URL,
      NODE_ENV: "test",
      LOG_LEVEL: "warn",
      AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-000001",
      EMAIL_TRANSPORT: "capture",
    },
  });
});

test("saved family members fill a booking in one tap, and new names are saved for next time", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  const email = uniq("family");

  // A bookable slot on a demo temple, a few days ahead.
  const types = await (await page.request.get(`${API}/v1/catalog/temples/${SLUG}/darshan-types`)).json();
  const typeId = (types.items as { id: string }[])[0]!.id;
  let slotId = "";
  for (let d = 2; d < 7 && !slotId; d++) {
    const date = new Date(Date.now() + d * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10);
    const day = await (
      await page.request.get(
        `${API}/v1/catalog/temples/${SLUG}/darshan-types/${typeId}/availability?date=${date}`,
      )
    ).json();
    slotId = (day.slots as { slotId: string; state: string }[]).find((s) => s.state !== "FULL")?.slotId ?? "";
  }
  expect(slotId).not.toBe("");

  // Sign in on the website (through the booking page) and save one person on the account page.
  await page.goto(`${WEB}/book?slot=${slotId}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  const mail = await latestEmail(page, email, /sign-in code/);
  await page.getByLabel("6-digit code").fill(/\b(\d{6})\b/.exec(mail)![1]!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/book\?slot=/);

  await page.goto(`${WEB}/account#family`);
  const family = page.locator("section#family");
  await expect(family.getByRole("heading", { name: "Family members" })).toBeVisible();
  await expect(family.getByText("No one saved yet.")).toBeVisible();
  await family.getByLabel("Name").fill("Amma");
  await family.getByLabel("Age group").selectOption("SENIOR");
  await family.getByRole("button", { name: "Add person" }).click();
  await expect(family.locator('[data-family-member="Amma"]')).toContainText("Senior");
  await expect(family.getByText("1 of 12 saved")).toBeVisible();
  // The same name again is refused, politely.
  await family.getByLabel("Name").fill("amma");
  await family.getByRole("button", { name: "Add person" }).click();
  await expect(family.getByText("Someone with this name is already saved.")).toBeVisible();
  await expectAccessible(page);

  // Booking: one tap fills Amma in; tap again takes her off; tap once more to keep her.
  await page.goto(`${WEB}/book?slot=${slotId}`);
  await page.getByLabel("Number of people").selectOption("2");
  await page.getByRole("button", { name: "Hold places" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  const chip = page.getByRole("button", { name: /Amma/ });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Person 1: Name")).toHaveValue("Amma");
  await expect(page.getByLabel("Person 1: Age group")).toHaveValue("SENIOR");
  await chip.click();
  await expect(page.getByLabel("Person 1: Name")).toHaveValue("");
  await chip.click();
  await page.getByLabel("Person 2: Name").fill("Ravi");
  await page.getByLabel("Save new names to my family list for next time").check();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page).toHaveURL(/\/bookings\/[0-9A-Z]{10}\?new=1/);

  // Ravi was added; Amma was not duplicated.
  await page.goto(`${WEB}/account#family`);
  await expect(family.locator('[data-family-member="Ravi"]')).toBeVisible();
  await expect(family.getByText("2 of 12 saved")).toBeVisible();

  // Remove Ravi again, with confirmation.
  await family.getByRole("button", { name: "Remove Ravi" }).click();
  await family.getByRole("button", { name: "Yes, remove" }).click();
  await expect(family.locator('[data-family-member="Ravi"]')).toHaveCount(0);
  await expect(family.getByText("1 of 12 saved")).toBeVisible();
});
