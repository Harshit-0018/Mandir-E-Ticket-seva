import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import {
  API,
  DATABASE_URL,
  expectAccessible,
  freshPage,
  latestEmail,
  openTempleTab,
  uniq,
  WEB,
} from "./helpers";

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

/**
 * Paid darshan (ADR-047). The E2E servers run without Razorpay keys, so this checks what devotees see then:
 * the price, the total, and that nothing pretends to take a payment. The payment itself (orders, signatures,
 * webhooks, refunds) is covered by the API integration tests against a fake Razorpay.
 */
test("paid darshan shows its price and cannot be booked while online payment is off", async ({ browser }) => {
  const page = await freshPage(browser);
  const options = await (await page.request.get(`${API}/v1/payments/options`)).json();
  expect(options).toEqual({ enabled: false, mode: null });

  const types = await (await page.request.get(`${API}/v1/catalog/temples/${SLUG}/darshan-types`)).json();
  const special = (types.items as { id: string; code: string; pricePaise: number }[]).find(
    (x) => x.code === "special",
  )!;
  expect(special.pricePaise).toBe(10_000);
  let slotId = "";
  for (let d = 2; d < 9 && !slotId; d++) {
    const date = new Date(Date.now() + d * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10);
    const day = await (
      await page.request.get(
        `${API}/v1/catalog/temples/${SLUG}/darshan-types/${special.id}/availability?date=${date}`,
      )
    ).json();
    slotId = (day.slots as { slotId: string; state: string }[]).find((s) => s.state !== "FULL")?.slotId ?? "";
  }
  expect(slotId).not.toBe("");

  // The temple page lists the price with the darshan type.
  await page.goto(`${WEB}/temples/${SLUG}`);
  await openTempleTab(page, "Book darshan");
  await page.getByText("Special Darshan (paid)", { exact: true }).first().click();
  await expect(page.getByText("₹100 per person")).toBeVisible();

  // Booking page: price, then (after holding) the total, the test-mode note, and a disabled Pay button.
  await page.goto(`${WEB}/book?slot=${slotId}`);
  const email = uniq("payer");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  const mail = await latestEmail(page, email, /sign-in code/);
  await page.getByLabel("6-digit code").fill(/\b(\d{6})\b/.exec(mail)![1]!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/book\?slot=/);
  await expect(page.getByText("₹100 per person")).toBeVisible();
  await expect(page.getByText(/Online payment is not available right now/)).toBeVisible();
  await page.getByLabel("Number of people").fill("2");
  await page.getByRole("button", { name: "Hold places" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByText("Total to pay: ₹200")).toBeVisible();
  await expect(page.getByText(/Razorpay test mode, no real money/)).toBeVisible();
  await page.getByLabel("Person 1: Name").fill("Sita");
  await page.getByLabel("Person 2: Name").fill("Ram");
  await expect(page.getByRole("button", { name: "Pay ₹200 and confirm" })).toBeDisabled();
  await expectAccessible(page);
});
