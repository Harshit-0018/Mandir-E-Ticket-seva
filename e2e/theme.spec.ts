import { expect, test } from "@playwright/test";
import { WEB, expectAccessible } from "./helpers";

const html = (page: import("@playwright/test").Page) => page.locator("html");
const themeButton = (page: import("@playwright/test").Page) => page.getByRole("button", { name: /^Theme: / });

test("theme switch: light, dark or match the device, remembered across visits", async ({ browser }) => {
  // A device that prefers dark: by default the site follows it (no attribute, CSS media query).
  // Header theme menu: tablet and desktop widths.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto(WEB);
  await expect(html(page)).not.toHaveAttribute("data-theme");
  await expect(themeButton(page)).toHaveAccessibleName("Theme: Match my device");

  // Light, even on a dark device; kept after reload (rendered by the server from the cookie).
  await themeButton(page).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  const bg = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(await bg()).toBe("rgb(247, 235, 223)");
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(themeButton(page)).toHaveAccessibleName("Theme: Light");
  await expectAccessible(page);

  // Dark.
  await themeButton(page).click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  expect(await bg()).toBe("rgb(24, 22, 20)");
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expectAccessible(page);

  // Back to the device setting.
  await themeButton(page).click();
  await expect(page.getByRole("button", { name: "Dark", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Match my device", exact: true }).click();
  await expect(html(page)).not.toHaveAttribute("data-theme");
  await page.reload();
  await expect(html(page)).not.toHaveAttribute("data-theme");
});

test("theme choice on a phone is in the menu panel", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto(WEB);
  await expect(themeButton(page)).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  const group = page.getByRole("group", { name: "Theme" });
  await group.getByRole("button", { name: "Light" }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(group.getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await context.close();
});
