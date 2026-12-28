import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  API,
  CONSOLE,
  DATABASE_URL,
  WEB,
  expectAccessible,
  freshPage,
  istDate,
  latestEmail,
  openAccountMenu,
  openLanguageMenu,
  pageErrors,
  publishContent,
  signInViaUi,
  uniq,
} from "./helpers";

const hiChip = (iso: string) =>
  new Intl.DateTimeFormat("hi-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

test("M7 journey: Hindi booking → my data download → account deletion → temple report and CSV", async ({
  browser,
}) => {
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Hindi Mandir ${suffix}`;
  const platformEmail = uniq("platform");
  const adminEmail = uniq("m7admin");
  const devoteeEmail = uniq("m7devotee");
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
  await expect(admin.getByRole("link", { name: "Reports", exact: true })).toBeVisible();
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
      capacity: 20,
      validFrom: "2026-01-01",
    },
  });
  expect(
    (await admin.request.post(`${base}/${type.id}/status`, { headers: h, data: { status: "ACTIVE" } })).ok(),
  ).toBe(true);

  // 1. The devotee switches the website to Hindi; the address and the page language follow.
  const devotee = await freshPage(browser);
  await devotee.goto(WEB);
  await openLanguageMenu(devotee);
  await devotee.getByRole("link", { name: "हिन्दी में पढ़ें (Read in Hindi)" }).click();
  await expect(devotee).toHaveURL(`${WEB}/hi`);
  await expect(devotee.locator("html")).toHaveAttribute("lang", "hi");
  await expect(devotee.getByRole("heading", { level: 1 })).toHaveText(
    "आपकी यात्रा मंदिर पहुँचने से पहले ही शुरू हो जाती है।",
  );
  await expectAccessible(devotee);

  // 2. Temple page in Hindi: UI translated, temple content marked as English.
  await expect
    .poll(async () => (await devotee.goto(`${WEB}/hi/temples/${slug}?tab=book`))?.status(), {
      timeout: 20_000,
    })
    .toBe(200);
  await expect(devotee.getByRole("heading", { name: templeName, level: 1 })).toHaveAttribute("lang", "en");
  await expect(devotee.getByText("मंदिर का विवरण अभी अंग्रेज़ी में है।", { exact: false })).toBeVisible();
  const availability = devotee.getByRole("region", { name: "दर्शन का समय और उपलब्धता" });
  await expect(availability).toBeVisible();
  const tomorrow = istDate(1);
  await availability.getByRole("button", { name: new RegExp(hiChip(tomorrow)) }).click();
  await expectAccessible(devotee);

  // 3. Booking in Hindi: sign-in returns to the Hindi booking page.
  await availability.getByRole("link", { name: "6:00 AM – 6:30 AM बुक करें", exact: true }).click();
  await expect(devotee).toHaveURL(/\/hi\/sign-in\?returnTo=/);
  await devotee.getByLabel("ईमेल पता").fill(devoteeEmail);
  await devotee.getByRole("button", { name: "मुझे कोड ईमेल करें" }).click();
  const otpMail = await latestEmail(devotee, devoteeEmail, /sign-in code/);
  await devotee.getByLabel("6 अंकों का कोड").fill(/\b(\d{6})\b/.exec(otpMail)![1]!);
  await devotee.getByRole("button", { name: "साइन इन" }).click();
  await expect(devotee).toHaveURL(/\/hi\/book\?slot=/);
  await expect(devotee.getByRole("heading", { name: "दर्शन बुक करें", level: 1 })).toBeVisible();
  await devotee.getByLabel("लोगों की संख्या").fill("2");
  await devotee.getByRole("button", { name: "जगह रोकें" }).click();
  await expect(devotee.getByRole("timer")).toBeVisible();
  await devotee.getByLabel("व्यक्ति 1: नाम").fill("आशा देवी");
  await devotee.getByLabel("व्यक्ति 2: नाम").fill("रवि कुमार");
  await expectAccessible(devotee);
  await devotee.getByRole("button", { name: "बुकिंग की पुष्टि करें" }).click();
  await expect(devotee).toHaveURL(/\/hi\/bookings\/[0-9A-Z]{10}\?new=1/);
  const ref = /\/bookings\/([0-9A-Z]{10})/.exec(devotee.url())![1]!;
  await expect(devotee.getByText("बुकिंग पुष्ट हो गई।", { exact: false })).toBeVisible();
  await expectAccessible(devotee);

  // 4. Back to English on the same page.
  await openLanguageMenu(devotee);
  await devotee.getByRole("link", { name: "Read in English" }).click();
  await expect(devotee).toHaveURL(new RegExp(`${WEB}/bookings/${ref}`));
  await expect(devotee.getByRole("heading", { name: `Booking ${ref}`, level: 1 })).toBeVisible();

  // 5. Temple report shows the booking; CSV downloads with the same figures.
  await admin.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(admin.getByRole("heading", { name: "Reports", level: 1 })).toBeVisible();
  const row = admin.getByRole("row", { name: new RegExp(`^${tomorrow}`) });
  await expect(row.getByRole("cell").nth(1)).toHaveText("80"); // 4 slots × 20 places
  await expect(row.getByRole("cell").nth(3)).toHaveText("2"); // booked people
  await expectAccessible(admin);
  const [csv] = await Promise.all([
    admin.waitForEvent("download"),
    admin.getByRole("button", { name: "Download CSV" }).click(),
  ]);
  const csvText = readFileSync((await csv.path())!, "utf8");
  expect(csvText.split("\r\n")).toContain(`${tomorrow},4,80,1,2,0,0,0,0,,`);

  // 6. My account: download my data (contains the booking), then delete the account.
  await openAccountMenu(devotee);
  await devotee.getByRole("banner").getByRole("link", { name: "Account", exact: true }).click();
  await expect(devotee.getByRole("heading", { name: "My account", level: 1 })).toBeVisible();
  await expect(devotee.getByRole("main")).toContainText("•••@");
  await expect(devotee.getByRole("main")).not.toContainText(devoteeEmail);
  await expectAccessible(devotee);
  const [dl] = await Promise.all([
    devotee.waitForEvent("download"),
    devotee.getByRole("button", { name: "Download my data" }).click(),
  ]);
  const mine = JSON.parse(readFileSync((await dl.path())!, "utf8")) as {
    profile: { email: string };
    bookings: { ref: string; attendees: { name: string }[] }[];
  };
  expect(mine.profile.email).toBe(devoteeEmail);
  expect(mine.bookings[0]).toMatchObject({ ref });
  expect(mine.bookings[0]!.attendees.map((a) => a.name)).toEqual(["आशा देवी", "रवि कुमार"]);

  const deleteButton = devotee.getByRole("button", { name: "Delete my account permanently" });
  await expect(deleteButton).toBeDisabled();
  await devotee.getByLabel("Type DELETE to confirm").fill("DELETE");
  await deleteButton.click();
  await expect(devotee.getByText("Your account has been deleted.", { exact: false })).toBeVisible();
  await devotee.goto(`${WEB}/bookings`);
  await expect(devotee).toHaveURL(/\/sign-in\?returnTo=/);

  // 7. The places went back; the report counts a cancellation and no names anywhere.
  await admin.getByRole("button", { name: "Show report" }).click();
  await expect(row.getByRole("cell").nth(3)).toHaveText("0");
  await expect(row.getByRole("cell").nth(4)).toHaveText("1");
  await expect(admin.getByText("आशा देवी")).toHaveCount(0);

  expect(pageErrors).toEqual([]);
});
