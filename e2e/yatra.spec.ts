import { expect, test } from "@playwright/test";
import { WEB, freshPage, expectAccessible } from "./helpers";
test("My Yatra keeps a plan separate from personal passes", async ({ browser }) => {
  const page = await freshPage(browser);
  await page.goto(WEB + "/my-yatra");
  const main = page.getByRole("main");
  await expect(main.getByText("Sign in to see your bookings.")).toBeVisible();
  await expectAccessible(page);
  await page.evaluate(() =>
    localStorage.setItem(
      "mds.route.v1",
      JSON.stringify({
        at: Date.now(),
        days: [
          {
            date: "2027-01-02",
            places: [
              {
                name: "Sample temple",
                city: "Kochi",
                demo: true,
                arrival: "06:30",
                slug: "demo-krishna-temple-kochi",
              },
            ],
          },
        ],
      }),
    ),
  );
  await page.reload();
  await expect(main.getByRole("link", { name: /Sample temple/ })).toHaveAttribute(
    "href",
    "/temples/demo-krishna-temple-kochi",
  );

  const phone = main.getByRole("checkbox", { name: "Charge your phone and save directions" });
  await phone.check();
  await expect(main.getByText("1 of 4 ready")).toBeVisible();
  await page.reload();
  await expect(phone).toBeChecked();
  await expectAccessible(page);

  const family = main.getByRole("button", { name: "Family", exact: true });
  const comfort = main.getByRole("button", { name: "Senior comfort" });
  await family.click();
  await comfort.click();
  await main.getByRole("checkbox", { name: /meeting point/ }).check();
  await page.reload();
  await expect(comfort).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("checkbox", { name: /meeting point/ })).toBeChecked();
  await expect(main.getByText(/Access details unavailable/)).toBeVisible();
  await expect(main.getByRole("link", { name: /Plan with extra rest/ })).toHaveAttribute(
    "href",
    /pace=relaxed/,
  );
  await expectAccessible(page);
  await family.click();
  await comfort.click();
  await expect(phone).toBeChecked();
  await phone.uncheck();
  await expect(main.getByText("0 of 4 ready")).toBeVisible();
  await main.getByRole("button", { name: "Remove saved route" }).click();
  await page.reload();
  await expect(main.getByText(/Save a route from/)).toBeVisible();
  await page.close();
});
