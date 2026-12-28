import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { writeQrVideo } from "./fake-camera";
import {
  API,
  CONSOLE,
  DATABASE_URL,
  expectAccessible,
  freshPage,
  latestEmail,
  pageErrors,
  publishContent,
  signInViaUi,
  uniq,
  WEB,
} from "./helpers";

test("M5 journey: devotee's QR pass is scanned by camera at the gate → partial admission → offline manual reference → synced → already used", async ({
  browser,
}) => {
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Gate Mandir ${suffix}`;
  const platformEmail = uniq("platform");
  const adminEmail = uniq("gateadmin");
  const devoteeEmail = uniq("pilgrim");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // Setup: published DEMO temple whose slots run all day, so the next slot's gate window is open now.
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
  const setup = await freshPage(browser);
  await setup.goto(inviteLink);
  await signInViaUi(setup, adminEmail);
  await setup.getByRole("button", { name: "Go to workspace" }).click();
  const h = { origin: CONSOLE };
  const base = `${API}/v1/temples/${templeId}/darshan-types`;
  const type = await (
    await setup.request.post(base, {
      headers: h,
      data: {
        code: "general",
        nameEn: "General Darshan",
        durationMinutes: 30,
        maxGroupSize: 4,
        bookingWindowDays: 2,
        cancellationCutoffMinutes: 0,
      },
    })
  ).json();
  expect(
    (
      await setup.request.post(`${base}/${type.id}/templates`, {
        headers: h,
        data: {
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          startTime: "00:00",
          endTime: "24:00",
          slotMinutes: 30,
          capacity: 50,
          validFrom: "2026-01-01",
        },
      })
    ).ok(),
  ).toBe(true);
  expect(
    (await setup.request.post(`${base}/${type.id}/status`, { headers: h, data: { status: "ACTIVE" } })).ok(),
  ).toBe(true);

  // 1. A devotee books two places in the next slot (UI booking is covered by the M4 journey).
  const devotee = await freshPage(browser);
  await devotee.goto(`${WEB}/sign-in`);
  await devotee.getByLabel("Email address").fill(devoteeEmail);
  await devotee.getByRole("button", { name: "Email me a code" }).click();
  await devotee
    .getByLabel("6-digit code")
    .fill(/\b(\d{6})\b/.exec(await latestEmail(devotee, devoteeEmail, /sign-in code/))![1]!);
  await devotee.getByRole("button", { name: "Sign in" }).click();
  await expect(
    devotee.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My bookings" }),
  ).toBeVisible();
  const cal = await (await devotee.request.get(`${API}/v1/catalog/temples/${slug}/darshan-types`)).json();
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 330 * 60_000 + 86_400_000).toISOString().slice(0, 10);
  let slotId: string | undefined;
  for (const date of [today, tomorrow]) {
    const day = await (
      await devotee.request.get(
        `${API}/v1/catalog/temples/${slug}/darshan-types/${cal.items[0].id}/availability?date=${date}`,
      )
    ).json();
    slotId ??= day.slots[0]?.slotId;
  }
  const wh = { origin: WEB };
  const hold = await (
    await devotee.request.post(`${API}/v1/holds`, {
      headers: { ...wh, "idempotency-key": randomUUID() },
      data: { slotId, pax: 2 },
    })
  ).json();
  const booking = await (
    await devotee.request.post(`${API}/v1/bookings`, {
      headers: { ...wh, "idempotency-key": randomUUID() },
      data: {
        holdId: hold.id,
        attendees: [
          { displayName: "Meera Iyer", ageBand: "ADULT" },
          { displayName: "Gopal Iyer", ageBand: "SENIOR" },
        ],
      },
    })
  ).json();
  const ref = booking.ref as string;

  // 2. The booking page shows the QR pass; the confirmation email carries it too.
  await devotee.goto(`${WEB}/bookings/${ref}`);
  await expect(devotee.getByRole("heading", { name: "Your entry pass" })).toBeVisible();
  await expect(devotee.getByRole("img", { name: `Entry pass QR code for booking ${ref}` })).toBeVisible();
  await expect(devotee.getByText("Demonstration pass")).toBeVisible();
  await expectAccessible(devotee);
  const mail = await (
    await devotee.request.get(`${API}/v1/dev/mailbox?to=${encodeURIComponent(devoteeEmail)}`)
  ).json();
  expect(mail.subject).toContain(ref);
  expect(mail.attachments).toEqual([
    expect.objectContaining({ filename: `pass-${ref}.png`, cid: "pass-qr" }),
  ]);
  const pass = await (await devotee.request.get(`${API}/v1/bookings/${ref}/pass`)).json();

  // 3. Gate staff open the scanner on a phone whose camera sees the devotee's QR code.
  const video = join(tmpdir(), `mds-pass-${suffix}.y4m`);
  writeQrVideo(video, pass.token);
  const gateBrowser = await chromium.launch({
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${video}`,
    ],
  });
  const gateContext = await gateBrowser.newContext({
    permissions: ["camera"],
    viewport: { width: 412, height: 915 },
  });
  const gate = await gateContext.newPage();
  gate.on("pageerror", (err) => pageErrors.push(`${gate.url()}: ${err.message}`));
  await gate.goto(`${CONSOLE}/temples/${templeId}/scan`);
  await signInViaUi(gate, adminEmail);
  // A second navigation can abort the sign-in request on a slower device.
  await expect(gate.getByRole("heading", { name: "Sign in to the console" })).toBeHidden();
  await gate.goto(`${CONSOLE}/temples/${templeId}/scan`);
  await expect(gate.getByRole("heading", { name: "Scan passes", level: 1 })).toBeVisible();
  await expectAccessible(gate);

  await gate.getByRole("button", { name: "Start camera" }).click();
  const result = gate.getByRole("status").filter({ hasText: ref });
  await expect(result).toContainText("Valid pass", { timeout: 15_000 });
  await expect(result).toContainText("2 of 2 still to enter");
  await expect(result).toContainText("Gopal Iyer (Senior (60+))");
  await expect(result).toContainText("Demonstration booking");
  await expectAccessible(gate);

  // 4. Only one of the two has arrived: admit 1.
  await gate.getByLabel("People entering now").selectOption("1");
  await gate.getByRole("button", { name: "Admit 1" }).click();
  await expect(result).toContainText("Admitted 1");
  await expect(result).toContainText("1 of 2 still to enter");

  // 5. The second person arrives later without a phone, while the gate's network is down (ADR-055):
  // staff type the reference, it is checked against the list saved in the browser and admitted offline.
  const offlineList = gate.getByTestId("offline-list");
  await expect(offlineList).toContainText(/Saved list for .+: \d+ bookings/);
  await offlineList.getByRole("button", { name: /I am the designated scanner/ }).click();
  await gateContext.setOffline(true);
  await gate.getByLabel("Booking reference or pass code").fill(ref.toLowerCase());
  await gate.getByRole("button", { name: "Check" }).click();
  await expect(result).toContainText("Valid pass");
  await expect(result).toContainText("Checked offline");
  await expect(result).toContainText("1 of 2 still to enter");
  await gate.getByRole("button", { name: "Admit 1" }).click();
  await expect(result).toContainText("Admitted 1");
  await expect(result).toContainText("0 of 2 still to enter");
  await expect(offlineList).toContainText("1 offline admissions waiting to be sent");
  // Back online: the queued admission is sent by itself with its idempotency key.
  await gateContext.setOffline(false);
  await expect(offlineList).toContainText("1 offline admissions sent to the temple's server.", {
    timeout: 15_000,
  });
  await expect(offlineList).not.toContainText("waiting to be sent");

  // 6. Scanning the same pass again is refused.
  await gate.getByRole("button", { name: "Scan next pass" }).click();
  await expect(result).toContainText("Already used", { timeout: 15_000 });
  await expect(gate.getByRole("button", { name: /^Admit/ })).toHaveCount(0);
  await gateBrowser.close();

  // 7. The devotee sees both entries; the console's bookings list counts them.
  await devotee.reload();
  await expect(devotee.getByText("2 of 2 people have entered.")).toBeVisible();
  await expect(devotee.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  const list = await (
    await setup.request.get(`${API}/v1/temples/${templeId}/bookings?date=${booking.slot.localDate}`)
  ).json();
  expect(list.totals).toMatchObject({ confirmedPax: 2, admitted: 2 });

  // 8. The console's booking list: summary, status filter, details panel and a CSV export without names.
  await setup.goto(`${CONSOLE}/temples/${templeId}/bookings`);
  await setup.getByLabel("Date", { exact: true }).fill(booking.slot.localDate);
  const summary = setup.getByLabel("Summary for this date");
  await expect(summary.locator("div", { hasText: "People entered" })).toHaveText(/People entered\s*2$/);
  await expect(summary.locator("div", { hasText: "Confirmed" })).toHaveText(/Confirmed\s*1$/);
  await setup.getByRole("button", { name: /^Cancelled/ }).click();
  await expect(setup.getByText("No bookings match")).toBeVisible();
  await setup.getByRole("button", { name: /^All/ }).click();
  await setup.getByRole("button", { name: `Open booking ${ref}` }).click();
  const panel = setup.getByRole("dialog", { name: ref });
  await expect(panel).toContainText("2 of 2 people entered");
  await expect(panel).toContainText("Gopal Iyer");
  await expectAccessible(setup);
  await setup.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  const [download] = await Promise.all([
    setup.waitForEvent("download"),
    setup.getByRole("button", { name: "Export CSV" }).click(),
  ]);
  const csv = readFileSync((await download.path())!, "utf8");
  expect(csv).toContain(ref);
  expect(csv).not.toContain("Meera");

  expect(pageErrors).toEqual([]);
});
