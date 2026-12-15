import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  API,
  chipLabel,
  CONSOLE,
  DATABASE_URL,
  expectAccessible,
  freshPage,
  istDate,
  latestEmail,
  pageErrors,
  publishContent,
  signInViaUi,
  uniq,
  WEB,
} from "./helpers";

test("M4 journey: devotee books a darshan slot → confirmation email → temple sees it → devotee cancels", async ({
  browser,
}) => {
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Booking Mandir ${suffix}`;
  const platformEmail = uniq("platform");
  const adminEmail = uniq("bookadmin");
  const devoteeEmail = uniq("devotee");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // Setup: published DEMO temple with an active daily schedule.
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
  await expect(admin.getByRole("link", { name: "Bookings", exact: true })).toBeVisible();
  const h = { origin: CONSOLE };
  const base = `${API}/v1/temples/${templeId}/darshan-types`;
  const type = await (
    await admin.request.post(base, {
      headers: h,
      data: {
        code: "general",
        nameEn: "General Darshan",
        durationMinutes: 30,
        maxGroupSize: 4,
        bookingWindowDays: 7,
        cancellationCutoffMinutes: 60,
      },
    })
  ).json();
  expect(
    (
      await admin.request.post(`${base}/${type.id}/templates`, {
        headers: h,
        data: {
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          startTime: "06:00",
          endTime: "08:00",
          slotMinutes: 30,
          capacity: 20,
          validFrom: "2026-01-01",
        },
      })
    ).ok(),
  ).toBe(true);
  expect(
    (await admin.request.post(`${base}/${type.id}/status`, { headers: h, data: { status: "ACTIVE" } })).ok(),
  ).toBe(true);

  // 1. A devotee picks tomorrow's first slot; booking needs sign-in and returns to the slot.
  const tomorrow = istDate(1);
  const devotee = await freshPage(browser);
  await expect
    .poll(async () => (await devotee.goto(`${WEB}/temples/${slug}?tab=book`))?.status(), { timeout: 20_000 })
    .toBe(200);
  await devotee.getByRole("button", { name: new RegExp(chipLabel(tomorrow)) }).click();
  await devotee.getByRole("link", { name: "Book 6:00 AM – 6:30 AM" }).click();
  await expect(devotee).toHaveURL(/\/sign-in\?returnTo=/);
  await devotee.getByLabel("Email address").fill(devoteeEmail);
  await devotee.getByRole("button", { name: "Email me a code" }).click();
  const otpMail = await latestEmail(devotee, devoteeEmail, /sign-in code/);
  await devotee.getByLabel("6-digit code").fill(/\b(\d{6})\b/.exec(otpMail)![1]!);
  await devotee.getByRole("button", { name: "Sign in" }).click();
  await expect(devotee).toHaveURL(/\/book\?slot=/);
  await expect(devotee.getByRole("heading", { name: "Book darshan", level: 1 })).toBeVisible();
  await expect(devotee.getByText("Demonstration temple: this booking is fictional")).toBeVisible();
  await expect(devotee.getByRole("heading", { name: "General Darshan" })).toBeVisible();
  await expect(
    devotee.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My bookings" }),
  ).toBeVisible();
  await expectAccessible(devotee);

  // 2. Hold two places, see the countdown, enter attendees, confirm.
  await devotee.getByRole("button", { name: "One person more" }).click();
  await expect(devotee.getByLabel("Number of people")).toHaveValue("2");
  await devotee.getByRole("button", { name: "Hold places" }).click();
  await expect(devotee.getByRole("timer")).toContainText(/Places held for (9:\d\d|10:00)/);
  await devotee.getByLabel("Person 1: Name").fill("Asha Devi");
  await devotee.getByLabel("Person 2: Name").fill("Ravi Kumar");
  await devotee.getByLabel("Person 2: Age group").selectOption("SENIOR");
  await expectAccessible(devotee);
  await devotee.getByRole("button", { name: "Confirm booking" }).click();

  await expect(devotee).toHaveURL(/\/bookings\/[0-9A-Z]{10}\?new=1/);
  const ref = /\/bookings\/([0-9A-Z]{10})/.exec(devotee.url())![1]!;
  await expect(devotee.getByRole("heading", { name: `Booking ${ref}`, level: 1 })).toBeVisible();
  await expect(devotee.getByText("Booking confirmed. We have emailed you the details.")).toBeVisible();
  await expect(devotee.getByText("Ravi Kumar")).toBeVisible();
  await expect(devotee.getByText("Senior (60+)")).toBeVisible();
  await expectAccessible(devotee);

  // 3. Confirmation email, clearly marked as a demo.
  const mail = await latestEmail(devotee, devoteeEmail, /Booking confirmed/);
  expect(mail).toContain(`[Demo] Booking confirmed: General Darshan, ${templeName} (${ref})`);
  expect(mail).toContain("DEMONSTRATION booking");
  expect(mail).toContain(`${WEB}/bookings/${ref}`);

  // 4. It is listed under My bookings.
  await devotee.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My bookings" }).click();
  await expect(devotee.getByRole("link", { name: `General Darshan · ${templeName}` })).toBeVisible();
  await expect(devotee.getByText(ref)).toBeVisible();
  await expectAccessible(devotee);

  // 5. Temple staff see it, with attendee names, in the console.
  await admin.getByRole("link", { name: "Bookings", exact: true }).click();
  await admin.getByLabel("Date", { exact: true }).fill(tomorrow);
  const summary = admin.getByLabel("Summary for this date");
  const figure = (name: string) => summary.locator("div", { hasText: name });
  await expect(figure("Confirmed")).toHaveText(/Confirmed\s*1$/);
  await expect(figure("People expected")).toHaveText(/People expected\s*2$/);
  await admin.getByRole("button", { name: `Open booking ${ref}` }).click();
  const panel = admin.getByRole("dialog", { name: ref });
  await expect(panel).toContainText("Asha Devi");
  await expect(panel).toContainText("Adult");
  await expectAccessible(admin);
  await panel.getByRole("button", { name: "Close" }).click();

  // 6. The devotee cancels (with confirmation); places are released.
  await devotee.getByRole("link", { name: `General Darshan · ${templeName}` }).click();
  await devotee.getByRole("button", { name: "Cancel booking" }).click();
  await expect(devotee.getByText("Cancel this booking?")).toBeVisible();
  await devotee.getByRole("button", { name: "Yes, cancel booking" }).click();
  await expect(devotee.getByText("Booking cancelled. We have emailed you a confirmation.")).toBeVisible();
  await expect(devotee.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(devotee.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  await latestEmail(devotee, devoteeEmail, /Booking cancelled/);

  await admin.getByRole("button", { name: "Refresh" }).click();
  await expect(figure("Confirmed")).toHaveText(/Confirmed\s*0$/);
  await expect(figure("Cancelled")).toHaveText(/Cancelled\s*1$/);
  await expect(figure("People expected")).toHaveText(/People expected\s*0$/);

  expect(pageErrors).toEqual([]);
});
