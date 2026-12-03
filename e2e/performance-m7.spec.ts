import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, WEB } from "./helpers";

/**
 * Performance budgets (M7). Measured on the production build in CI; generous enough for a shared
 * runner, tight enough to catch a heavy dependency or a layout shift sneaking in.
 */
const BUDGET = { jsKb: 300, lcpMs: 2500, cls: 0.1 };

async function measure(page: Page, url: string) {
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(500);
  return page.evaluate(
    () =>
      new Promise<{ jsKb: number; lcpMs: number; cls: number }>((resolve) => {
        let lcp = 0;
        let cls = 0;
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) lcp = Math.max(lcp, e.startTime);
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
            if (!e.hadRecentInput) cls += e.value;
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => {
          const js = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
            .filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"))
            .reduce((n, r) => n + (r.encodedBodySize || r.transferSize), 0);
          resolve({
            jsKb: Math.round(js / 1024),
            lcpMs: Math.round(lcp),
            cls: Math.round(cls * 1000) / 1000,
          });
        }, 300);
      }),
  );
}

test.describe("website budgets and accessibility basics", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Chromium performance APIs");

  for (const path of ["/", "/hi", "/temples", "/hi/temples"]) {
    test(`stays within budget: ${path}`, async ({ page }) => {
      const m = await measure(page, `${WEB}${path}`);
      test.info().annotations.push({ type: "metrics", description: JSON.stringify(m) });
      expect(m.jsKb, "compressed JavaScript (KB)").toBeLessThanOrEqual(BUDGET.jsKb);
      expect(m.lcpMs, "largest contentful paint (ms)").toBeLessThanOrEqual(BUDGET.lcpMs);
      expect(m.cls, "cumulative layout shift").toBeLessThanOrEqual(BUDGET.cls);
    });
  }

  test("reflows at 320 px wide (WCAG 1.4.10) in both languages, without sideways scrolling", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of [
      "/",
      "/hi",
      "/temples",
      "/hi/temples",
      "/hi/sign-in",
      "/about",
      "/hi/privacy",
      "/hi/terms",
    ]) {
      await page.goto(`${WEB}${path}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
    }
  });

  test("keyboard: the first Tab reaches 'Skip to main content', which moves focus to the page", async ({
    page,
  }) => {
    for (const [path, label] of [
      ["/", "Skip to main content"],
      ["/hi", "मुख्य सामग्री पर जाएँ"],
    ] as const) {
      await page.goto(`${WEB}${path}`);
      await page.keyboard.press("Tab");
      const skip = page.getByRole("link", { name: label });
      await expect(skip).toBeFocused();
      await expect(skip).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#main$/);
    }
  });

  test("not-found and offline states are clear and accessible in Hindi", async ({ page, context }) => {
    const res = await page.goto(`${WEB}/hi/no-such-page`);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "पेज नहीं मिला", level: 1 })).toBeVisible();
    await expectAccessible(page);

    await page.goto(`${WEB}/hi`);
    await context.setOffline(true);
    await expect(page.getByText("आप ऑफ़लाइन हैं।", { exact: false })).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText("आप फिर से ऑनलाइन हैं।")).toBeVisible();
  });

  test("English addresses are canonical: /en/… redirects to the plain path", async ({ page }) => {
    await page.goto(`${WEB}/en/temples`);
    await expect(page).toHaveURL(`${WEB}/temples`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
