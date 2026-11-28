import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";

const API = "http://localhost:4000";
const CONSOLE = "http://localhost:3001";
const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://mds:mds@localhost:5432/mds_dev";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const uniq = (label: string) => `${label}-${randomUUID().slice(0, 8)}@e2e.example`;

async function latestEmail(page: Page, to: string, contains: RegExp) {
  let text = "";
  await expect
    .poll(
      async () => {
        const res = await page.request.get(`${API}/v1/dev/mailbox?to=${encodeURIComponent(to)}`);
        if (!res.ok()) return false;
        const body = (await res.json()) as { subject: string; text: string };
        text = `${body.subject}\n${body.text}`;
        return contains.test(text);
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return text;
}

async function signInViaUi(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Sign in to the console" })).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  const mail = await latestEmail(page, email, /is your Mandir Darshan Seva sign-in code/);
  const otp = /\b(\d{6})\b/.exec(mail)![1]!;
  await page.getByLabel("6-digit code").fill(otp);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
}

const pageErrors: string[] = [];

async function freshPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (err) => pageErrors.push(`${page.url()}: ${err.message}`));
  return page;
}

test("M1 journey: platform onboarding → invitation → temple admin manages members", async ({ browser }) => {
  // Bootstrap a platform admin with the real CLI.
  const platformEmail = uniq("platform");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // 1. Platform admin signs in and sees the platform card.
  const platform = await freshPage(browser);
  await platform.goto(`${CONSOLE}/`);
  await expect(platform).toHaveURL(/\/sign-in\?next=/);
  await expectAccessible(platform);
  await signInViaUi(platform, platformEmail);
  await expect(platform.getByRole("heading", { name: "Platform administration" })).toBeVisible();
  await expectAccessible(platform);

  // 2. Onboard a temple and invite its first administrator.
  const templeName = `E2E Mandir ${randomUUID().slice(0, 6)}`;
  const adminEmail = uniq("tadmin");
  await platform.getByRole("link", { name: "Temples", exact: true }).click();
  await expect(platform.getByRole("heading", { name: "Temples", level: 1 })).toBeVisible();
  await platform.getByLabel("Temple name").fill(templeName);
  await expect(platform.getByLabel("URL slug")).toHaveValue(/^e2e-mandir-/);
  await platform.getByLabel("Booking mode").selectOption("DEMO");
  await platform.getByLabel("First administrator's email (optional)").fill(adminEmail);
  await platform.getByRole("button", { name: "Onboard a temple" }).click();
  await expect(platform.getByText(`${templeName} created.`)).toBeVisible();
  await expect(platform.getByRole("heading", { name: templeName })).toBeVisible();
  await expectAccessible(platform);

  // 3. The invitee opens the emailed link, signs in, and is returned to accept it.
  const invitation = await latestEmail(platform, adminEmail, /#token=/);
  const link = /(http:\/\/localhost:3001\/invitations\/accept#token=[\w-]+)/.exec(invitation)![1]!;
  const admin = await freshPage(browser);
  await admin.goto(link);
  await signInViaUi(admin, adminEmail);
  await expect(admin.getByText("You have joined the temple as Temple administrator.")).toBeVisible();
  await expect(admin).not.toHaveURL(/token=/);
  await admin.getByRole("button", { name: "Go to workspace" }).click();
  if (pageErrors.length) throw new Error(pageErrors.join("\n"));

  // 4. Members page: invite gate staff, see the pending invitation, cannot demote the last admin.
  await expect(admin.getByRole("heading", { name: `Members · ${templeName}` })).toBeVisible();
  await expectAccessible(admin);
  const staffEmail = uniq("gate");
  await admin.getByLabel("Email", { exact: true }).fill(staffEmail);
  await admin.getByLabel("Role", { exact: true }).selectOption("gate_staff");
  await admin.getByRole("button", { name: "Send invitation" }).click();
  await expect(admin.getByText(`Invitation sent to ${staffEmail}.`)).toBeVisible();
  await expect(admin.getByRole("listitem").filter({ hasText: staffEmail })).toContainText("Gate staff");

  await admin.getByLabel(`Change role for ${adminEmail}`).selectOption("viewer");
  await expect(
    admin.getByRole("alert").filter({ hasText: "at least one active temple administrator" }),
  ).toBeVisible();

  // 5. Audit log shows the history, newest first.
  await admin.getByRole("link", { name: "Audit log" }).click();
  await expect(admin.getByRole("heading", { name: "Audit log" })).toBeVisible();
  const actions = admin.getByRole("row").locator("td:nth-child(3)");
  await expect(actions.first()).toHaveText("membership.invited");
  await expect(admin.getByRole("cell", { name: "temple.created" })).toBeVisible();
  await expectAccessible(admin);

  // 6. Signing out ends the session.
  await admin.getByRole("button", { name: "Sign out" }).click();
  await expect(admin).toHaveURL(/\/sign-in/);
  await admin.goto(`${CONSOLE}/`);
  await expect(admin).toHaveURL(/\/sign-in/);

  // No uncaught JavaScript errors anywhere in the journey.
  expect(pageErrors).toEqual([]);
});
