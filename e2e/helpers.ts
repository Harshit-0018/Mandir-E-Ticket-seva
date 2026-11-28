import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page } from "@playwright/test";

export const API = "http://localhost:4000";
export const CONSOLE = "http://localhost:3001";
export const WEB = "http://localhost:3000";
export const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://mds:mds@localhost:5432/mds_dev";
export const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export const uniq = (label: string) => `${label}-${randomUUID().slice(0, 8)}@e2e.example`;

export async function latestEmail(page: Page, to: string, contains: RegExp) {
  let text = "";
  await expect
    .poll(
      async () => {
        const res = await page.request.get(`${API}/v1/dev/mailbox?to=${encodeURIComponent(to)}`);
        if (!res.ok()) return false;
        const body = (await res.json()) as { subject: string; text: string };
        text = `${body.subject}\n${body.text}`;
        return contains.test(text);
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return text;
}

export async function signInViaUi(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Sign in to the console" })).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  const mail = await latestEmail(page, email, /is your Mandir Darshan Seva sign-in code/);
  const otp = /\b(\d{6})\b/.exec(mail)![1]!;
  await page.getByLabel("6-digit code").fill(otp);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
}

export const pageErrors: string[] = [];

export async function freshPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (err) => pageErrors.push(`${page.url()}: ${err.message}`));
  return page;
}
