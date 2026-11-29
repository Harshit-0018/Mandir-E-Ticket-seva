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
  pageErrors,
  signInViaUi,
  uniq,
  WEB,
} from "./helpers";

/** IST calendar date `days` from now, as YYYY-MM-DD. */
const istDate = (days: number) =>
  new Date(Date.now() + 330 * 60_000 + days * 86_400_000).toISOString().slice(0, 10);
const chip = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const chipLabel = (iso: string) => chip.format(new Date(`${iso}T00:00:00Z`));

/** Publishes minimal verified content through the real review API so the temple becomes public. */
async function publishContent(reviewer: Page, templeId: string, name: string) {
  const today = istDate(0);
  const document = {
    texts: {
      en: {
        name,
        shortDescription: "A demonstration temple used in automated tests.",
        about: "This temple exists only in the test database.",
      },
    },
    location: {
      lat: 18.52,
      lng: 73.85,
      addressLine: "Test Road",
      city: "Pune",
      district: "Pune",
      stateCode: "MH",
      pincode: "411001",
    },
    deities: ["Ganesha"],
    tags: [],
    timings: [],
    facilities: [],
    gates: [],
    media: [],
    links: {},
    sources: [{ key: "demo", type: "OTHER", title: "Fictional demonstration content", capturedAt: today }],
    provenance: {
      about: { sourceKey: "demo", verifiedAt: today },
      location: { sourceKey: "demo", verifiedAt: today },
    },
  };
  const headers = { origin: CONSOLE };
  const base = `${API}/v1/admin/temples/${templeId}/content`;
  expect((await reviewer.request.put(`${base}/draft`, { headers, data: { document } })).ok()).toBe(true);
  const submitted = await reviewer.request.post(`${base}/submit`, { headers });
  expect(submitted.ok()).toBe(true);
  const revisionId = ((await submitted.json()) as { working: { id: string } }).working.id;
  const approved = await reviewer.request.post(`${API}/v1/admin/content/reviews/${revisionId}`, {
    headers,
    data: { decision: "approve", comment: "E2E" },
  });
  expect(approved.ok()).toBe(true);
}

test("M3 journey: temple admin builds a darshan schedule → slots generated → public availability", async ({
  browser,
}) => {
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Schedule Mandir ${suffix}`;
  const platformEmail = uniq("platform");
  const adminEmail = uniq("scheduler");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // 1. Platform onboards a DEMO temple and publishes its basic content.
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

  // 2. The temple admin joins and opens the schedule.
  const invitation = await latestEmail(platform, adminEmail, /#token=/);
  const link = /(http:\/\/localhost:3001\/invitations\/accept#token=[\w-]+)/.exec(invitation)![1]!;
  const admin = await freshPage(browser);
  await admin.goto(link);
  await signInViaUi(admin, adminEmail);
  await admin.getByRole("button", { name: "Go to workspace" }).click();
  await admin.getByRole("link", { name: "Schedule", exact: true }).click();
  await expect(admin.getByRole("heading", { name: "Darshan schedule", level: 1 })).toBeVisible();
  await expect(admin.getByText("No darshan types yet.")).toBeVisible();
  await expectAccessible(admin);

  // 3. Create a darshan type.
  await admin.getByLabel("Name (English)").fill("Morning Darshan");
  await admin.getByLabel("Short id").fill("morning");
  await admin.getByLabel("Show slots for the next (days)").fill("7");
  await admin.getByRole("button", { name: "Create darshan type" }).click();
  await expect(admin.getByText("Darshan type created.")).toBeVisible();
  await admin.getByRole("link", { name: "Manage: Morning Darshan" }).click();
  await expect(admin.getByRole("heading", { name: "Morning Darshan", level: 1 })).toBeVisible();
  await expect(admin.getByText("Draft", { exact: true })).toBeVisible();

  // Activation needs at least one weekly window.
  await admin.getByRole("button", { name: "Activate and generate slots" }).click();
  await expect(admin.getByRole("alert").filter({ hasText: "at least one weekly time window" })).toBeVisible();

  // 4. Weekly window every day 06:00–12:00, 30-minute slots; overlapping windows are refused.
  const windowForm = admin
    .locator("form")
    .filter({ has: admin.getByRole("heading", { name: "Add time window" }) });
  await windowForm.getByRole("button", { name: "Add time window" }).click();
  await expect(admin.getByText("Time window added.")).toBeVisible();
  await windowForm.getByLabel("Start").fill("11:00");
  await windowForm.getByLabel("End").fill("13:00");
  await windowForm.getByRole("button", { name: "Add time window" }).click();
  await expect(admin.getByRole("alert").filter({ hasText: "overlaps another one" })).toBeVisible();

  await admin.getByRole("button", { name: "Activate and generate slots" }).click();
  await expect(admin.getByText("Activated. Slots have been generated.")).toBeVisible();
  await expect(admin.getByText(/\d+ open slots from/)).toBeVisible();

  // 5. A closed day, two days from now.
  const closedDay = istDate(2);
  const tomorrow = istDate(1);
  const excForm = admin
    .locator("form")
    .filter({ has: admin.getByRole("heading", { name: "Add special date" }) });
  await excForm.getByLabel("Date").fill(closedDay);
  await excForm.getByLabel("Reason (shown to devotees)").fill("Closed for E2E cleaning");
  await excForm.getByRole("button", { name: "Add special date" }).click();
  await expect(admin.getByText("Special date added.")).toBeVisible();
  await expect(admin.getByText("Closed for E2E cleaning")).toBeVisible();

  // Slots table for tomorrow: 12 half-hour slots of 100.
  await admin.getByLabel("Slots on").fill(tomorrow);
  const rows = admin.locator("table tbody tr");
  await expect(rows).toHaveCount(12);
  await expect(rows.first().getByRole("rowheader")).toHaveText("06:00–06:30");
  await expect(rows.first().getByRole("cell").first()).toHaveText("100");
  await expectAccessible(admin);

  // 6. Devotees see availability on the public temple page.
  const visitor = await freshPage(browser);
  await expect
    .poll(async () => (await visitor.goto(`${WEB}/temples/${slug}`))?.status(), { timeout: 20_000 })
    .toBe(200);
  await expect(visitor.getByRole("heading", { name: "Darshan timings and availability" })).toBeVisible();
  await expect(visitor.getByText("Demonstration schedule")).toBeVisible();
  await visitor.getByRole("button", { name: new RegExp(`${chipLabel(closedDay)}.*Closed`) }).click();
  await expect(visitor.getByText("Note from the temple: Closed for E2E cleaning")).toBeVisible();
  await expect(visitor.getByText("No slots on this date.")).toBeVisible();
  await visitor.getByRole("button", { name: new RegExp(chipLabel(tomorrow)) }).click();
  const firstSlot = visitor.getByRole("listitem").filter({ hasText: "6:00 AM – 6:30 AM" });
  await expect(firstSlot).toContainText("Available");
  await expect(visitor.getByText(/capacity|booked/i)).toHaveCount(0); // counts stay internal
  await expectAccessible(visitor);

  // 7. Deactivating removes the schedule from the public page.
  await admin.getByRole("button", { name: "Deactivate" }).click();
  await expect(admin.getByText("Deactivating removes all future slots")).toBeVisible();
  await admin.getByRole("button", { name: "Deactivate" }).click();
  await expect(admin.getByText("Deactivated. Future unbooked slots were removed.")).toBeVisible();
  // Public schedule responses are cached for at most 15 seconds.
  await expect
    .poll(
      async () => {
        await visitor.reload();
        await expect(visitor.getByRole("heading", { name: templeName, level: 1 })).toBeVisible();
        await visitor.waitForLoadState("networkidle");
        return visitor.getByRole("heading", { name: "Darshan timings and availability" }).count();
      },
      { timeout: 30_000, intervals: [3_000] },
    )
    .toBe(0);

  expect(pageErrors).toEqual([]);
});
