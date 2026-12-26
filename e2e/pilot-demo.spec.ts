import { expect, test } from "@playwright/test";
import { WEB, freshPage } from "./helpers";
test("a trustee can explore the console overview and contact form without signing in or writing to the API", async ({
  browser,
}) => {
  const p = await freshPage(browser);
  const writes: string[] = [];
  p.on("request", (r) => {
    if (r.url().includes("/v1/") && ["POST", "PUT", "PATCH", "DELETE"].includes(r.method()))
      writes.push(r.method());
  });
  await p.goto(WEB + "/for-temples");

  await expect(p.locator("#demo")).toHaveCount(0);
  await expect(p.getByText("A note from the founder")).toBeVisible();
  await expect(p.locator("#console-title")).toBeVisible();
  await expect(p.locator("main")).not.toContainText(/pilot|queue|morning darshan/i);
  await p.getByRole("link", { name: "Contact our team" }).click();
  await expect(p.getByLabel("Temple name")).toBeInViewport();
  expect(writes).toEqual([]);
});
