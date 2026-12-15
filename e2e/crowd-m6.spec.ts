import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  API,
  CONSOLE,
  DATABASE_URL,
  WEB,
  expectAccessible,
  freshPage,
  latestEmail,
  openTempleTab,
  pageErrors,
  publishContent,
  signInViaUi,
  uniq,
} from "./helpers";

test("M6 journey: staff crowd reports reach devotees live with provenance → stale data marked → simulated patterns and suggestions → pause and announcement shown live", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Crowd Mandir ${suffix}`;
  const platformEmail = uniq("platform");
  const adminEmail = uniq("crowdadmin");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // Setup: a published DEMO temple with slots all day for the next days, and its administrator.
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
  const inviteLink = /(http:\/\/localhost:3001\/invitations\/accept#token=[\w-]+)/.exec(invitation)![1]!;
  const admin = await freshPage(browser);
  await admin.goto(inviteLink);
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
        durationMinutes: 60,
        maxGroupSize: 4,
        bookingWindowDays: 3,
        cancellationCutoffMinutes: 0,
      },
    })
  ).json();
  for (const r of [
    await admin.request.post(`${base}/${type.id}/templates`, {
      headers: h,
      data: {
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        startTime: "05:00",
        endTime: "22:00",
        slotMinutes: 60,
        capacity: 50,
        validFrom: "2026-01-01",
      },
    }),
    await admin.request.post(`${base}/${type.id}/status`, { headers: h, data: { status: "ACTIVE" } }),
  ])
    expect(r.ok()).toBe(true);

  // 1. Devotee page: no crowd data yet, and the page says so instead of guessing.
  const devotee = await freshPage(browser);
  await devotee.goto(`${WEB}/temples/${slug}`);
  await openTempleTab(devotee, "Crowd");
  const crowd = devotee.getByRole("region", { name: "Crowd forecast" });
  const now = crowd.getByTestId("outlook-now");
  await expect(now).toContainText("Crowd not known");
  await expect(now).toContainText("No recent information from the temple");
  await expect(now).toContainText("Not known");

  // 2. A late staff report shows as observed with its age; when it is older than the freshness limit it is
  //    marked out of date (freshness shortened to 10 minutes for the test).
  const late = await admin.request.post(`${API}/v1/temples/${templeId}/crowd/observations`, {
    headers: h,
    data: { metric: "WAIT_MINUTES", value: 40, observedAt: new Date(Date.now() - 25 * 60_000).toISOString() },
  });
  expect(late.status()).toBe(201);
  await expect(now).toContainText("40 min"); // pushed live, no reload
  await expect(now).toContainText(/Reported by temple staff · Updated 2[456] min ago/);
  const settings = (s: object) =>
    admin.request.put(`${API}/v1/temples/${templeId}/crowd/settings`, {
      headers: h,
      data: { nominalThroughputPerMinute: 20, ...s },
    });
  expect((await settings({ freshnessMinutes: 10, levelThresholds: null })).ok()).toBe(true);
  await devotee.reload();
  await expect(now).toContainText(/Last report 2[456] min ago; conditions may have changed/);
  await expectAccessible(devotee);
  await admin.goto(`${CONSOLE}/temples/${templeId}/crowd`);
  await expect(admin.getByRole("heading", { name: "What devotees see now" })).toBeVisible();
  await expect(admin.getByText("Out of date", { exact: true }).first()).toBeVisible();

  // 3. Console: set thresholds and freshness, then report a queue: the devotee sees an estimate, live.
  await admin.getByLabel("Mark figures out of date after (minutes)").fill("30");
  await admin.getByLabel("Moderate from", { exact: true }).fill("100");
  await admin.getByLabel("High from", { exact: true }).fill("300");
  await admin.getByLabel("Very high from", { exact: true }).fill("600");
  await admin.getByRole("button", { name: "Save settings" }).click();
  await expect(admin.getByText("Settings saved.")).toBeVisible();
  await admin.getByLabel("Value").fill("450");
  await admin.getByRole("button", { name: "Record", exact: true }).click();
  await expect(admin.getByText("Recorded. The public page shows it now.")).toBeVisible();
  await expect(now).toContainText("Estimated from the reported queue");
  await expect(now).toContainText("High crowd");
  await expect(now).toContainText("Consider visiting later");

  // A staff-reported crowd level replaces the estimated one, as observed.
  await admin.getByLabel("What are you reporting?").selectOption("DENSITY_LEVEL");
  await admin.getByLabel("Value").selectOption({ label: "Very high" });
  await admin.getByRole("button", { name: "Record", exact: true }).click();
  await expect(now).toContainText("Very high crowd");
  await expect(now).toContainText("Reported by temple staff");
  // Staff see the same headline in the console.
  const seen = admin.getByTestId("devotee-outlook");
  await expect(seen).toHaveAttribute("data-level", "VERY_HIGH");
  await expect(seen).toContainText("Reported by temple staff");
  await expect(admin.getByRole("table", { name: "Recent reports" }).getByRole("row")).toHaveCount(4);
  await expectAccessible(admin);

  // 4. Demo history: generated by the simulator, labelled as simulated on the heatmap and the suggestions.
  await admin.getByRole("button", { name: "Generate simulated history" }).click();
  await expect(admin.getByText(/Added \d+ simulated readings\./)).toBeVisible({ timeout: 30_000 });
  await devotee.reload();
  // The day's chart and seven days now come from the (simulated) usual pattern, and say so.
  await expect(crowd.getByRole("heading", { name: "Crowd by hour: Today" })).toBeVisible();
  await crowd
    .getByRole("button", { name: /^Tue|^Wed|^Thu|^Fri|^Sat|^Sun|^Mon/ })
    .nth(2)
    .click();
  await expect(crowd.getByRole("heading", { name: /^Crowd by hour: \d+ / })).toBeVisible();
  // Another day is all expectation, whatever the time of day the test runs.
  expect(await crowd.locator("[data-kind=EXPECTED]").count()).toBeGreaterThan(5);
  await crowd.getByText("How we know this").click();
  await expect(crowd).toContainText("the usual crowd for each weekday and hour over the last 8 weeks");
  await expect(crowd).toContainText("This is a demo temple: every crowd value here is simulated.");
  await openTempleTab(devotee, "Book darshan");
  const availability = devotee.getByRole("region", { name: "Darshan timings and availability" });
  await expect(availability.getByRole("heading", { name: "Suggested times on this day" })).toBeVisible();
  await expect(availability.getByText("Based on past crowd patterns (Simulated demo data).")).toBeVisible();
  await expect(availability.getByText(/Usual wait about \d+ min/).first()).toBeVisible();
  await expectAccessible(devotee);

  // 5. Ops: pause all bookings from "Today"; devotees see why, live, and no Book buttons; then resume.
  await admin.goto(`${CONSOLE}/temples/${templeId}/today`);
  await expect(admin.getByRole("heading", { name: "Today at a glance" })).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Darshan sessions today" })).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Update the crowd" })).toBeVisible();
  await expect(admin.getByText("Online booking is open.")).toBeVisible();
  await admin.getByLabel("Reason shown to devotees").fill("Gate maintenance until noon.");
  await admin.getByRole("button", { name: "Pause bookings" }).click();
  await expect(admin.getByText("All darshan types: Gate maintenance until noon.")).toBeVisible();
  await expect(devotee.getByText("Online booking is paused: Gate maintenance until noon.")).toBeVisible();
  await expect(availability.getByText("Bookings are paused: Gate maintenance until noon.")).toBeVisible();
  await expect(availability.getByRole("link", { name: /^Book / })).toHaveCount(0);
  await expectAccessible(admin);
  await admin.getByRole("button", { name: "Resume" }).click();
  await admin.getByRole("button", { name: "Resume" }).click(); // confirm
  await expect(admin.getByText("Online booking is open.")).toBeVisible();
  await expect(devotee.getByText("Online booking is paused: Gate maintenance until noon.")).toHaveCount(0);
  await expect(availability.getByRole("link", { name: /^Book / }).first()).toBeVisible();

  // 5b. Emergency mode (ADR-049): one confirmed switch; devotees see the notice first, live; bookings stop.
  const emergencyText = "Heavy rain: queue closed for one hour.";
  await admin.getByLabel("Message to devotees").fill(emergencyText);
  await admin.getByRole("button", { name: "Start emergency mode" }).click();
  await admin.getByRole("button", { name: "Yes, start now" }).click();
  await expect(admin.getByRole("heading", { name: /Emergency mode is ON/ })).toBeVisible();
  const notice = devotee.getByRole("alert").filter({ hasText: "Emergency notice from the temple" });
  await expect(notice).toContainText(emergencyText);
  await expect(availability.getByRole("link", { name: /^Book / })).toHaveCount(0);
  await expectAccessible(admin);
  await expectAccessible(devotee);
  await admin.getByRole("button", { name: "End emergency mode" }).click();
  await admin.getByRole("button", { name: "Yes, end now" }).click();
  await expect(admin.getByRole("heading", { name: "Emergency mode" })).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(availability.getByRole("link", { name: /^Book / }).first()).toBeVisible();

  // 5c. Gate to office (ADR-052): raised from the scanner, shown on Today, marked as dealt with.
  await admin.goto(`${CONSOLE}/temples/${templeId}/scan`);
  await admin.getByRole("button", { name: "Alert the office" }).click();
  const alertDialog = admin.getByRole("dialog", { name: "Alert the office" });
  await alertDialog.getByRole("button", { name: "Lost person" }).click();
  await alertDialog.getByLabel("Note (optional)").fill("Child in a red shirt near the shoe stand");
  await alertDialog.getByRole("button", { name: "Send to the office" }).click();
  await expect(alertDialog.getByText("Sent. The office can see it now.")).toBeVisible();
  await admin.goto(`${CONSOLE}/temples/${templeId}/today`);
  const gateAlerts = admin.getByRole("alert").filter({ hasText: "Alerts from the gates" });
  await expect(gateAlerts).toContainText("Child in a red shirt near the shoe stand");
  await expectAccessible(admin);
  await gateAlerts.getByRole("button", { name: "Mark as dealt with" }).click();
  await expect(gateAlerts).toHaveCount(0);

  // 6. Announcements: published in the console, shown on the temple page live with its importance in words.
  await admin.goto(`${CONSOLE}/temples/${templeId}/announcements`);
  await admin.getByLabel("Title").fill("North gate closed");
  await admin.getByLabel("Message").fill("Please use the south gate today.");
  await admin.getByLabel("Importance").selectOption("URGENT");
  await admin.getByRole("button", { name: "Publish" }).click();
  await expect(admin.getByText("North gate closed: Published")).toBeVisible();
  const notices = devotee.getByRole("region", { name: "Temple announcements" });
  await expect(notices.getByRole("heading", { name: "North gate closed" })).toBeVisible();
  await expect(notices.getByText("Urgent")).toBeVisible();
  await expectAccessible(admin);
  await admin.getByRole("button", { name: "Withdraw" }).click();
  await admin.getByRole("button", { name: "Withdraw" }).last().click();
  await expect(notices).toHaveCount(0);

  expect(pageErrors).toEqual([]);
});
