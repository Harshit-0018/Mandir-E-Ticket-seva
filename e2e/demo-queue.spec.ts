import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import {
  API,
  CONSOLE,
  DATABASE_URL,
  expectAccessible,
  freshPage,
  latestEmail,
  publishContent,
  signInViaUi,
  uniq,
  WEB,
} from "./helpers";

async function signInOnWebsite(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  const mail = await latestEmail(page, email, /sign-in code/);
  await page.getByLabel("6-digit code").fill(/\b(\d{6})\b/.exec(mail)![1]!);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("Virtual queue: a family joins and a demo gate reads their QR once", async ({ browser }) => {
  test.slow();
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Queue Mandir ${suffix}`;
  const platformEmail = uniq("platform");
  const adminEmail = uniq("waitadmin");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // Published DEMO temple without booking inventory.
  const platform = await freshPage(browser);
  await platform.goto(`${CONSOLE}/admin/temples`);
  await signInViaUi(platform, platformEmail);
  await platform.getByLabel("Temple name").fill(templeName);
  const slug = await platform.getByLabel("URL slug").inputValue();
  await platform.getByLabel("Booking mode").selectOption("DEMO");
  await platform.getByLabel("First administrator's email (optional)").fill(adminEmail);
  await platform.getByRole("button", { name: "Onboard a temple" }).click();
  await expect(platform.getByText(`${templeName} created.`)).toBeVisible();
  const temples = await (await platform.request.get(`${API}/v1/admin/temples`)).json();
  const templeId = (temples.items as { id: string; slug: string }[]).find((x) => x.slug === slug)!.id;
  await publishContent(platform, templeId, templeName);
  const invitation = await latestEmail(platform, adminEmail, /#token=/);
  const admin = await freshPage(browser);
  await admin.goto(/(http:\/\/localhost:3001\/invitations\/accept#token=[\w-]+)/.exec(invitation)![1]!);
  await signInViaUi(admin, adminEmail);
  await admin.getByRole("button", { name: "Go to workspace" }).click();

  const page = await freshPage(browser);
  await page.goto(WEB + "/sign-in");
  await signInOnWebsite(page, uniq("familyqueue"));
  await expect(page).not.toHaveURL(/\/sign-in/);
  await page.goto(WEB + "/temples/" + slug + "#demo-queue");
  const queue = page.locator("#demo-queue");
  await queue.getByRole("combobox").selectOption("4");
  await queue.getByRole("button", { name: "Join demo queue" }).click();
  await expect(queue.getByText("D-1", { exact: true })).toBeVisible();
  await expectAccessible(page);
  await admin.goto(CONSOLE + "/temples/" + templeId + "/scan");
  await admin.getByRole("button", { name: /Call next group/ }).click();
  const token = queue.getByRole("img", { name: "Scan demo token" });
  await expect(token).toBeVisible({ timeout: 25000 });
  await expect.poll(() => token.evaluate((el) => (el as HTMLCanvasElement).width)).toBe(176);
  const png = await token.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  // Feed the actual canvas through a synthetic camera. Keep the real decoder and API.
  await admin.evaluate(async (data) => {
    const source = document.createElement("canvas");
    source.width = source.height = 352;
    const img = new Image();
    img.src = data;
    await img.decode();
    const ctx = source.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        const stream = source.captureStream(10);
        const timer = setInterval(() => {
          if (!stream.active) clearInterval(timer);
          else ctx.drawImage(img, 0, 0, 352, 352);
        }, 100);
        return stream;
      },
    });
  }, png);
  await admin.getByRole("button", { name: "Scan demo token" }).click();
  await expect(admin.getByText(/Demo check-in complete/)).toBeVisible({ timeout: 15000 });
  await expect(queue.getByText("Demo check-in complete")).toBeVisible({ timeout: 25000 });
  await page.close();
  await admin.close();
  await platform.close();
});
