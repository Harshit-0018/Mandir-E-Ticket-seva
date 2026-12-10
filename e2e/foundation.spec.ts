import { expect, test } from "@playwright/test";
import { CONSOLE, expectAccessible, WEB } from "./helpers";

test.describe("public website", () => {
  test("sign-in hides Google until keys are configured and keeps email codes (ADR-045)", async ({ page }) => {
    await page.goto(`${WEB}/sign-in`);
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
    await expectAccessible(page);
  });

  test("home renders with search and no WCAG 2.2 AA violations", async ({ page }) => {
    await page.goto(`${WEB}/`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Your journey begins before you reach the temple." }),
    ).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Search temples" })).toBeVisible();
    await expectAccessible(page);
  });

  test("search works without JavaScript-only controls and has no WCAG violations", async ({ page }) => {
    await page.goto(`${WEB}/`);
    await page.getByRole("searchbox", { name: "Search temples" }).fill("zzqxwv-nomatch");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(/\/temples\?q=zzqxwv-nomatch/);
    await expect(page.getByText("No temples match your search.")).toBeVisible();
    await expectAccessible(page);
  });

  test("unknown temple returns 404 with a helpful page", async ({ page }) => {
    const res = await page.goto(`${WEB}/temples/no-such-temple-anywhere`);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Temple not found" })).toBeVisible();
  });

  test("robots and sitemap are served", async ({ request }) => {
    expect(await (await request.get(`${WEB}/robots.txt`)).text()).toContain("Sitemap:");
    const sitemap = await request.get(`${WEB}/sitemap.xml`);
    expect(sitemap.ok()).toBe(true);
    expect(await sitemap.text()).toContain("<urlset");
  });
});

test.describe("console", () => {
  test("is not indexable and sends signed-out users to sign-in", async ({ page }) => {
    const res = await page.goto(`${CONSOLE}/`);
    expect(res?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    expect(res?.headers()["x-frame-options"]).toBe("DENY");
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to the console");
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  });

  test("sign-in page has no WCAG 2.2 AA violations", async ({ page }) => {
    await page.goto(`${CONSOLE}/sign-in`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);
  });
});
