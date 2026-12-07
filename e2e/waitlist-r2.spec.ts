import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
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

async function signInOnWebsite(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  const mail = await latestEmail(page, email, /sign-in code/);
  await page.getByLabel("6-digit code").fill(/\b(\d{6})\b/.exec(mail)![1]!);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("R2 waitlist: a full slot is waited for, freed places are offered by email and booked", async ({
  browser,
}) => {
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Waitlist Mandir ${suffix}`;
  const platformEmail = uniq("platform");
  const adminEmail = uniq("waitadmin");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // Setup: published DEMO temple whose slots each take one person.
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
  await admin.request.post(`${base}/${type.id}/templates`, {
    headers: h,
    data: {
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      startTime: "06:00",
      endTime: "08:00",
      slotMinutes: 30,
      capacity: 1,
      validFrom: "2026-01-01",
    },
  });
  await admin.request.post(`${base}/${type.id}/status`, { headers: h, data: { status: "ACTIVE" } });

  // Someone books tomorrow's first slot, filling it.
  const tomorrow = istDate(2); // two days ahead keeps the slot well clear of the offer cut-off
  const avail = await (
    await admin.request.get(
      `${API}/v1/catalog/temples/${slug}/darshan-types/${type.id}/availability?date=${tomorrow}`,
    )
  ).json();
  const slotId = (avail.slots as { slotId: string }[])[0]!.slotId;
  const ownerEmail = uniq("owner");
  const owner = await freshPage(browser);
  await owner.goto(`${WEB}/sign-in`);
  await signInOnWebsite(owner, ownerEmail);
  await expect(owner).not.toHaveURL(/\/sign-in/);
  const w = { origin: WEB };
  const hold = await (
    await owner.request.post(`${API}/v1/holds`, {
      headers: { ...w, "Idempotency-Key": randomUUID() },
      data: { slotId, pax: 1 },
    })
  ).json();
  const booked = await (
    await owner.request.post(`${API}/v1/bookings`, {
      headers: { ...w, "Idempotency-Key": randomUUID() },
      data: { holdId: hold.id, attendees: [{ displayName: "Owner", ageBand: "ADULT" }] },
    })
  ).json();
  expect(booked.ref).toMatch(/^[0-9A-Z]{10}$/);

  // 1. A devotee finds the slot full and joins the waitlist (signing in on the way).
  const devoteeEmail = uniq("waiter");
  const devotee = await freshPage(browser);
  await expect
    .poll(async () => (await devotee.goto(`${WEB}/temples/${slug}?tab=book`))?.status(), { timeout: 20_000 })
    .toBe(200);
  await devotee.getByRole("button", { name: new RegExp(chipLabel(tomorrow)) }).click();
  await expect(devotee.getByRole("link", { name: "Book 6:00 AM – 6:30 AM" })).toHaveCount(0);
  await devotee.getByRole("link", { name: "Join waitlist: 6:00 AM – 6:30 AM" }).click();
  await expect(devotee).toHaveURL(/\/sign-in\?returnTo=/);
  await signInOnWebsite(devotee, devoteeEmail);
  await expect(devotee).toHaveURL(/\/book\?slot=/);
  await expect(devotee.getByRole("heading", { name: "This slot is full" })).toBeVisible();
  await expectAccessible(devotee);
  await devotee.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(devotee.getByRole("heading", { name: "You are on the waitlist" })).toBeVisible();
  await expect(devotee.getByText("Number 1 in line")).toBeVisible();

  await devotee.getByRole("link", { name: "See my waitlist" }).click();
  await expect(devotee.getByRole("heading", { name: "Waitlist", exact: true })).toBeVisible();
  await expect(devotee.getByText("Waiting", { exact: true })).toBeVisible();
  await expectAccessible(devotee);

  // 2. The booking is cancelled; the worker holds the place for the devotee and emails a link.
  const cancelled = await owner.request.post(`${API}/v1/bookings/${booked.ref}/cancel`, {
    headers: { ...w, "Idempotency-Key": randomUUID() },
    data: {},
  });
  expect(cancelled.ok()).toBe(true);
  const offer = await latestEmail(devotee, devoteeEmail, /Places are held for you/);
  expect(offer).toContain("[Demo] Places are held for you: General Darshan");
  const link = new RegExp(`(${WEB}/book\\?slot=${slotId}&hold=[0-9a-f-]{36})`).exec(offer)![1]!;

  // 3. My bookings shows the offer; the email link opens the booking with the place already held.
  await devotee.reload();
  await expect(devotee.getByText("Places held for you", { exact: true })).toBeVisible();
  await devotee.goto(link);
  await expect(devotee.getByRole("timer")).toContainText(/Places held for (2\d|30):\d\d/);
  await devotee.getByLabel("Person 1: Name").fill("Meera Bai");
  await devotee.getByRole("button", { name: "Confirm booking" }).click();
  await expect(devotee).toHaveURL(/\/bookings\/[0-9A-Z]{10}\?new=1/);
  await expect(devotee.getByText("Booking confirmed. We have emailed you the details.")).toBeVisible();

  await devotee.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My bookings" }).click();
  await expect(devotee.getByText("Booked", { exact: true })).toBeVisible();
  await expect(devotee.getByRole("link", { name: `General Darshan · ${templeName}` })).toBeVisible();

  expect(pageErrors).toEqual([]);
});
