import { expect, test } from "@playwright/test";
import { WEB, freshPage, expectAccessible } from "./helpers";
test("personal passport persists stamps and confirms removal", async ({ browser }) => {
  const page = await freshPage(browser);
  try {
    await page.goto(WEB + "/passport");
    const main = page.getByRole("main");
    await expect(main.getByText("Your first stamp starts here")).toBeVisible();
    const options = main.locator("select option");
    await expect(options.filter({ hasText: /Demo Temple|Demo Shiva/i })).toHaveCount(0);
    if ((await options.count()) > 1) {
      await main.locator("select").selectOption({ index: 1 });
      const add = main.getByRole("button", { name: "Add stamp" });
      await add.click();
      await expect(main.getByText("Stamp added")).toBeVisible();
      await add.click();
      await expect(main.getByText("Already recorded for this date.")).toBeVisible();
    } else {
      // Shards without a public directory still need to support existing stamps.
      await page.evaluate(() =>
        localStorage.setItem("mds.passport.v1", JSON.stringify([{ slug: "unlisted", date: "2025-01-01" }])),
      );
    }
    await page.reload();
    const remove = main.getByRole("button", { name: "Remove stamp" });
    await expect(remove).toBeVisible();
    await expectAccessible(page);
    await remove.click();
    await main.getByRole("button", { name: "Cancel" }).click();
    await remove.click();
    await expect(main.getByText("Remove this visit from your passport?")).toBeVisible();
    await remove.click();
    await expect(main.getByText("Your first stamp starts here")).toBeVisible();
  } finally {
    await page.context().close();
  }
});
