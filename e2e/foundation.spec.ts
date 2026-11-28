import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("public website", () => {
  test("home renders and reports live platform status", async ({ page }) => {
    await page.goto("http://localhost:3000/");
    await expect(page.getByRole("heading", { level: 1, name: "Mandir Darshan Seva" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("Platform services are running");
  });

  test("home has no WCAG 2.2 AA violations", async ({ page }) => {
    await page.goto("http://localhost:3000/");
    await expect(page.getByRole("status")).toHaveText("Platform services are running");
    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe("console", () => {
  test("is not indexable and sends signed-out users to sign-in", async ({ page }) => {
    const res = await page.goto("http://localhost:3001/");
    expect(res?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    expect(res?.headers()["x-frame-options"]).toBe("DENY");
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to the console");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("sign-in page has no WCAG 2.2 AA violations", async ({ page }) => {
    await page.goto("http://localhost:3001/sign-in");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });
});
