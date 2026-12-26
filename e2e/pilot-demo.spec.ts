import { expect, test } from "@playwright/test";
import { WEB, freshPage } from "./helpers";
test("a trustee rehearses a shift without signing in or writing to the API", async ({ browser }) => {
  const p = await freshPage(browser);
  const writes: string[] = [];
  p.on("request", (r) => {
    if (r.url().includes("/v1/") && ["POST", "PUT", "PATCH", "DELETE"].includes(r.method()))
      writes.push(r.method());
  });
  await p.goto(WEB + "/for-temples");
  await p.getByRole("link", { name: "Try the interactive demo" }).click();
  const demo = p.locator("#demo");
  const click = (name: string) => demo.getByRole("button", { name, exact: true }).click();
  await click("Pause bookings");
  await expect(demo.getByRole("button", { name: "Book and join the queue" })).toBeDisabled();
  await click("Resume bookings");
  await click("Book and join the queue");
  await expect(demo.getByText("2 min", { exact: true })).toBeVisible();
  await click("Open a second lane");
  await expect(demo.getByText("1 min", { exact: true })).toBeVisible();
  await click("Call next family · D-01");
  await click("Simulate QR scan");
  await expect(demo.getByText(/Admitted 3/)).toBeVisible();
  await click("Scan the same pass again");
  await expect(demo.getByRole("status")).toContainText("Already used");
  await demo.getByRole("button", { name: "Shift report", exact: true }).last().click();
  await expect(demo.getByText("Repeat scans blocked · 1")).toBeVisible();
  const file = p.waitForEvent("download");
  await click("Download CSV");
  expect((await file).suggestedFilename()).toBe("mandir-darshan-demo.csv");
  await click("Start over");
  await expect(demo.getByRole("button", { name: "Book and join the queue" })).toBeEnabled();
  expect(writes).toEqual([]);
});
