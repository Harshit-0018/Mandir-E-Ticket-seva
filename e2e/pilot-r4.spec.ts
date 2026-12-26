import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  CONSOLE,
  DATABASE_URL,
  WEB,
  expectAccessible,
  freshPage,
  latestEmail,
  signInViaUi,
  uniq,
} from "./helpers";

test("pilot readiness: a temple asks to join → staff track it → permission recorded → online booking on and off", async ({
  browser,
}) => {
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Pilot Mandir ${suffix}`;
  const trusteeEmail = uniq("trustee");
  const adminEmail = uniq("platform");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", adminEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // 1. A temple trustee finds "For temples" in the footer and sends a request.
  const trustee = await freshPage(browser);
  await trustee.goto(WEB);
  await trustee.getByRole("contentinfo").getByRole("link", { name: "For temples" }).click();
  await expect(
    trustee.getByRole("heading", { name: "Calmer darshan for your devotees", level: 1 }),
  ).toBeVisible();
  await expectAccessible(trustee);
  await trustee.getByLabel("Temple name").fill(templeName);
  await trustee.getByLabel("Town or city").fill("Nashik");
  await trustee.getByLabel("State").fill("Maharashtra");
  const onward = trustee.getByRole("button", { name: "Continue", exact: true });
  await onward.click();
  await expect(trustee.getByText("Choose at least one.")).toBeVisible();
  await trustee.getByLabel("Online darshan booking").check();
  await onward.click();
  await trustee.getByLabel("Your name").fill("Sunita Patil");
  await trustee.getByLabel("Your role at the temple").fill("Trustee");
  await trustee.getByLabel("Email address").fill(trusteeEmail);
  const review = trustee.getByRole("button", { name: "Review request" });
  await review.click();
  await expect(trustee.locator("#join")).not.toContainText(trusteeEmail);
  await trustee.getByRole("button", { name: "Edit temple needs" }).click();
  await expect(trustee.getByLabel("Temple name")).toHaveValue(templeName);
  await expect(trustee.getByLabel("Online darshan booking")).toBeChecked();
  await trustee.getByLabel("Crowd dashboard and alerts").check();
  await onward.click();
  await expect(trustee.getByLabel("Email address")).toHaveValue(trusteeEmail);
  await review.click();
  await trustee.getByRole("button", { name: "Send request" }).click();
  await expect(trustee.getByLabel(/I agree to be contacted/)).not.toBeChecked();
  await trustee.getByLabel(/I agree to be contacted/).check();
  await trustee.getByRole("button", { name: "Send request" }).click();
  await expect(trustee.getByText("Thank you, we have received your request")).toBeVisible();
  await expect(
    trustee.getByText("When is your temple busiest, and how do you inform visitors?"),
  ).toBeVisible();
  await expect(
    trustee.getByText("Which time slots fill first, and how many visitors can each accommodate?"),
  ).toBeVisible();
  // Platform staff are emailed about it.
  await latestEmail(trustee, adminEmail, new RegExp(`New temple request: ${templeName}`));

  // The same page in Hindi and Tamil.
  await trustee.goto(`${WEB}/hi/for-temples`);
  await expect(trustee.getByRole("heading", { name: "आपके भक्तों के लिए शांत दर्शन", level: 1 })).toBeVisible();
  await trustee.goto(`${WEB}/ta/for-temples`);
  await expect(trustee.getByRole("heading", { level: 1 })).toContainText("அமைதியான தரிசனம்");

  // 2. Platform staff get an email and see the request in the console.
  const admin = await freshPage(browser);
  await admin.goto(`${CONSOLE}/admin/temple-requests`);
  await signInViaUi(admin, adminEmail);
  const card = admin.getByRole("listitem").filter({ hasText: templeName });
  await expect(card.getByText("Online booking, Crowd dashboard")).toBeVisible();
  await admin.getByLabel("Search temple, city or state").fill(templeName);
  await card.getByRole("button", { name: /Manage/ }).click();
  await card.getByLabel("Next action").selectOption("DEMO");
  await card.getByLabel("Follow-up date (IST)").fill("2025-01-05");
  await card.getByLabel("Status").selectOption("CONTACTED");
  await card.getByLabel("Staff note").fill("Visited on Monday");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("Saved.")).toBeVisible();
  await expect(card.getByText("Overdue", { exact: true })).toBeVisible();
  await admin.reload();
  await admin.getByRole("button", { name: /Due or overdue/ }).click();
  await card.getByRole("button", { name: /Manage/ }).click();
  await expect(card.getByLabel("Staff note")).toHaveValue("Visited on Monday");
  await card.getByLabel("Mark current follow-up done").check();
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card).toHaveCount(0);
  await admin.getByRole("button", { name: /All enquiries/ }).click();
  await card.getByRole("button", { name: /Manage/ }).click();
  await expect(card.getByText(/Completed.*Demo/)).toBeVisible();
  await expectAccessible(admin);

  // 3. The temple is onboarded as information-only (online booking cannot be chosen at creation).
  await admin.goto(`${CONSOLE}/admin/temples`);
  await expect(admin.getByLabel("Booking mode").locator('option[value="NATIVE"]')).toHaveCount(0);
  await admin.getByLabel("Temple name").fill(templeName);
  await admin.getByLabel("Booking mode").selectOption("INFO_ONLY");
  await admin.getByRole("button", { name: "Onboard a temple" }).click();
  await expect(admin.getByText(`${templeName} created.`)).toBeVisible();
  await admin.getByRole("link", { name: `Permissions: ${templeName}` }).click();
  await expect(admin.getByRole("heading", { name: `Permissions: ${templeName}` })).toBeVisible();

  // Booking cannot be switched on before a permission is recorded.
  await expect(admin.getByRole("button", { name: "Switch online booking on" })).toBeDisabled();
  await expect(admin.getByText("Record an active booking permission first.")).toBeVisible();

  // 4. Record the written permission, then switch booking on.
  await admin.getByLabel("Signed by (name)").fill("Shri V. Kulkarni");
  await admin.getByLabel("Their role").fill("Executive Officer");
  await admin.getByLabel("Where the signed document is kept").fill("Letter 7/2026, Pilot folder");
  await admin.getByRole("button", { name: "Record permission" }).click();
  await expect(admin.getByText("Permission recorded.")).toBeVisible();
  await expect(admin.getByText("Active", { exact: true })).toBeVisible();
  await admin.getByRole("button", { name: "Switch online booking on" }).click();
  await expect(admin.getByText("Online booking is now on.")).toBeVisible();
  await expect(admin.getByText("On: devotees can book this temple here.")).toBeVisible();
  await expectAccessible(admin);

  // 5. The last permission cannot be revoked while booking is on; switch off, then revoke.
  await admin.getByRole("button", { name: "Revoke" }).click();
  await admin.getByLabel("Reason for revoking").fill("Pilot paused");
  await admin.getByRole("button", { name: "Revoke permission" }).click();
  await expect(admin.getByText(/Switch online booking off before revoking/)).toBeVisible();
  await admin.getByRole("button", { name: "Switch online booking off" }).click();
  await expect(admin.getByText("Online booking is now off.")).toBeVisible();
  await admin.getByRole("button", { name: "Revoke permission" }).click();
  await expect(admin.getByText("Permission revoked.")).toBeVisible();
  await expect(admin.getByText(/Revoked on .*: Pilot paused/)).toBeVisible();
});
