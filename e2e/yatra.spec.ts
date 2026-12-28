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

test("Narad ji answers saved-journey prompts locally and keeps the checklist private", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  const asks: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/assistant/ask")) asks.push(request.method());
  });
  await page.goto(WEB + "/my-yatra");
  await page.evaluate(() =>
    localStorage.setItem(
      "mds.route.v1",
      JSON.stringify({
        at: Date.now(),
        family: true,
        comfort: true,
        party: 4,
        checked: ["phone"],
        days: [
          {
            date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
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
  const main = page.getByRole("main");
  await main.getByRole("link", { name: /Ask Narad ji about my trip/ }).click();
  await main.getByRole("button", { name: /What’s my next stop/ }).click();
  await expect(main.getByText(/Your next planned stop is Sample temple/)).toBeVisible();
  await expect(main.getByText(/Access details unavailable/)).toBeVisible();
  await main.getByRole("button", { name: /What’s left to prepare/ }).click();
  await expect(main.getByText(/Agree on a meeting point/)).toBeVisible();
  await expect(main.getByText("Charge your phone and save directions")).toHaveCount(0);
  await expectAccessible(page);
  expect(asks).toEqual([]);
  await page.close();
});

test("shared-device cleanup requires confirmation and preserves other storage", async ({ browser }) => {
  const page = await freshPage(browser);
  try {
    await page.goto(WEB + "/my-yatra");
    await page.evaluate(() => {
      localStorage.setItem("mds.route.v1", "{}");
      localStorage.setItem("mds.passport.v1", "[]");
      localStorage.setItem("mds.gate.queue", "keep");
    });
    const main = page.getByRole("main");
    const clear = main.getByRole("button", { name: "Clear route and stamps" });
    await clear.click();
    await main.getByRole("button", { name: "Cancel", exact: true }).click();
    expect(await page.evaluate(() => localStorage.getItem("mds.passport.v1"))).toBe("[]");
    await clear.click();
    await main.getByRole("button", { name: "Yes, clear both" }).click();
    await expect(main.getByText("Route and stamps cleared.")).toBeVisible();
    expect(
      await page.evaluate(() =>
        ["mds.route.v1", "mds.passport.v1", "mds.gate.queue"].map((k) => localStorage.getItem(k)),
      ),
    ).toEqual([null, null, "keep"]);
  } finally {
    await page.context().close();
  }
});
