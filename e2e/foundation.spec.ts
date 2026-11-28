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
  test("is not indexable and renders", async ({ page }) => {
    const res = await page.goto("http://localhost:3001/");
    expect(res?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    expect(res?.headers()["x-frame-options"]).toBe("DENY");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mandir Darshan Seva Console");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("console has no WCAG 2.2 AA violations", async ({ page }) => {
    await page.goto("http://localhost:3001/");
    await expect(page.getByRole("status")).toHaveText("Platform services are running");
    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });
});
