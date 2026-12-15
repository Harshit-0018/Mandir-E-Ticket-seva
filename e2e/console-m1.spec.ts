import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  CONSOLE,
  DATABASE_URL,
  expectAccessible,
  freshPage,
  latestEmail,
  pageErrors,
  signInViaUi,
  uniq,
} from "./helpers";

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

  // 5b. Someone who is not a member of this temple (here the platform admin) sees no data from it.
  // 5a. Display preferences: the ivory light theme and the folded menu are remembered after a reload.
  const html = admin.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await admin.getByRole("button", { name: "Light theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await admin.getByRole("button", { name: "Collapse menu" }).click();
  await expect(html).toHaveAttribute("data-sidebar", "collapsed");
  await admin.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(html).toHaveAttribute("data-sidebar", "collapsed");
  await expectAccessible(admin);
  await admin.getByRole("button", { name: "Expand menu" }).click();
  await admin.getByRole("button", { name: "Dark theme" }).click();
  await expect(html).toHaveAttribute("data-sidebar", "expanded");
  await expect(html).toHaveAttribute("data-theme", "dark");

  const templeId = /\/temples\/([0-9a-f-]{36})\//.exec(admin.url())![1]!;
  await platform.goto(`${CONSOLE}/temples/${templeId}/today`);
  await expect(
    platform.getByRole("heading", { name: "You do not have access to this temple" }),
  ).toBeVisible();
  await expectAccessible(platform);

  // 6. Signing out ends the session.
  await admin.getByRole("button", { name: "Sign out" }).click();
  await expect(admin).toHaveURL(/\/sign-in/);
  await admin.goto(`${CONSOLE}/`);
  await expect(admin).toHaveURL(/\/sign-in/);

  // No uncaught JavaScript errors anywhere in the journey.
  expect(pageErrors).toEqual([]);
});
