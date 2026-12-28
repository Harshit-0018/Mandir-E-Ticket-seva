import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  API,
  chipLabel,
  CONSOLE,
  DATABASE_URL,
  freshPage,
  istDate,
  latestEmail,
  publishContent,
  signInViaUi,
  uniq,
} from "./helpers";

const APP = "http://localhost:8082";

/**
 * The Expo app's own screens and code, run through its web build at phone size: browse → temple →
 * sign in with a code → book → QR pass, which still opens with no network.
 */
test("R2 mobile app: browse, sign in, book and open the saved pass offline", async ({ browser }) => {
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E App Mandir ${suffix}`;
  const platformEmail = uniq("platform");
  const adminEmail = uniq("appadmin");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });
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
      capacity: 20,
      validFrom: "2026-01-01",
    },
  });
  await admin.request.post(`${base}/${type.id}/status`, { headers: h, data: { status: "ACTIVE" } });

  // 1. Browse and search in the app.
  const app = await freshPage(browser);
  await app.goto(APP);
  await expect(app.getByRole("heading", { name: "Find your temple" })).toBeVisible();
  await app.getByLabel("Search temples").fill(templeName);
  await app.getByRole("link", { name: templeName }).click();
  await expect(app.getByRole("heading", { name: templeName, level: 1 })).toBeVisible();
  // The temple screen is in sections, as on the website.
  await app.getByRole("tab", { name: "Crowd", exact: true }).click();
  await expect(app.getByText("Estimated waiting time")).toBeVisible();
  await expect(app.getByRole("button", { name: "See crowd forecast" })).toBeVisible();
  await app.getByRole("tab", { name: "Book darshan" }).click();
  await expect(
    app.getByText("Demonstration schedule: these slots are part of a fictional demo temple."),
  ).toBeVisible();

  // 2. Pick tomorrow's first slot; booking asks to sign in with an emailed code.
  const tomorrow = istDate(1);
  await app.getByRole("radio", { name: new RegExp(chipLabel(tomorrow)) }).click();
  await app.getByRole("button", { name: "Book 6:00 AM – 6:30 AM" }).click();
  await expect(app.getByText("Sign in to book. You will come straight back here.")).toBeVisible();
  await app.getByRole("button", { name: "Sign in", exact: true }).click();
  const email = uniq("appuser");
  await app.getByLabel("Email address").fill(email);
  await app.getByRole("button", { name: "Email me a code" }).click();
  const otpMail = await latestEmail(app, email, /sign-in code/);
  await app.getByLabel("6-digit code").fill(/\b(\d{6})\b/.exec(otpMail)![1]!);
  await app.getByRole("button", { name: "Sign in", exact: true }).click();

  // 3. Back on the booking screen: hold two places, name them, confirm.
  await expect(app.getByText("Demonstration temple: this booking is fictional")).toBeVisible();
  await app.getByRole("button", { name: "One person more" }).click();
  await app.getByRole("button", { name: "Hold places" }).click();
  await expect(app.getByText(/Places held for (9:\d\d|10:00)/)).toBeVisible();
  await app.getByLabel("Person 1: Name").fill("Asha Devi");
  await app.getByLabel("Person 2: Name").fill("Ravi Kumar");
  await app
    .getByRole("radiogroup", { name: "Person 2: Age group" })
    .getByRole("radio", { name: "Senior (60+)" })
    .click();
  await app.getByRole("button", { name: "Review booking" }).click();
  await expect(app.getByText("Ravi Kumar", { exact: true })).toBeVisible();
  await app.getByRole("button", { name: "Edit people" }).click();
  await expect(app.getByLabel("Person 2: Name")).toHaveValue("Ravi Kumar");
  await app.getByRole("button", { name: "Review booking" }).click();
  await app.getByRole("button", { name: "Confirm booking" }).click();
  await expect(app.getByText("Booking confirmed. We have emailed you the details.")).toBeVisible();
  const title = await app.getByRole("heading", { name: /^Booking [0-9A-Z]{10}$/ }).textContent();
  const ref = title!.slice("Booking ".length);
  await expect(app.getByRole("img", { name: `Entry pass QR code for booking ${ref}` })).toBeVisible();
  await expect(app.getByText("Ravi Kumar (Senior (60+))")).toBeVisible();

  await app.getByRole("button", { name: "Enlarge entry pass" }).click();
  await expect(app.getByRole("button", { name: "Close", exact: true })).toBeVisible();
  await app.getByRole("button", { name: "Close", exact: true }).click();
  // 4. The booking is in My bookings; with no network the saved pass still opens.
  await app.goto(`${APP}/bookings`);
  await expect(app.getByRole("link", { name: `General Darshan · ${templeName}` })).toBeVisible();
  await app.context().setOffline(true);
  await app.getByRole("tab", { name: "Past" }).click();
  await app.getByRole("tab", { name: "Upcoming" }).click();
  await expect(
    app.getByText("You are offline. Showing the upcoming bookings saved on this phone."),
  ).toBeVisible();
  await app.getByRole("link", { name: `General Darshan · ${templeName}` }).click();
  await expect(app.getByText(/You are offline. This pass was saved on your phone/)).toBeVisible();
  await expect(app.getByRole("img", { name: `Entry pass QR code for booking ${ref}` })).toBeVisible();
  await app.context().setOffline(false);

  // 5. Language: the app switches to Hindi.
  await app.goto(`${APP}/account`);
  // The account opens with a greeting and the email; signing out is the last thing on the page.
  await expect(app.getByTestId("profile-header")).toContainText("•••@");
  await expect(app.getByTestId("profile-header")).not.toContainText(email);
  await expect(app.getByTestId("profile-header").getByRole("heading")).toHaveText(/^Namaste/);
  await app.getByRole("radio", { name: "हिन्दी" }).click();
  await expect(app.getByRole("heading", { name: "मेरा खाता", level: 1 })).toBeVisible();
  // …and to Tamil.
  await app.getByRole("radio", { name: "தமிழ்" }).click();
  await expect(app.getByRole("heading", { name: "என் கணக்கு", level: 1 })).toBeVisible();
  // Booking notifications are offered only where push can work (a phone app with a project id), never on the web.
  await expect(app.getByTestId("notifications-card")).toHaveCount(0);
});

test("R2 mobile app: gate staff admit online, keep admitting offline, and sync when back online", async ({
  browser,
}) => {
  const platformEmail = uniq("platform");
  const adminEmail = uniq("gateadmin");
  const templeName = `E2E Gate Mandir ${randomUUID().slice(0, 6)}`;
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });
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
        code: "allday",
        nameEn: "All-day Darshan",
        durationMinutes: 30,
        maxGroupSize: 4,
        bookingWindowDays: 7,
        cancellationCutoffMinutes: 0,
      },
    })
  ).json();
  await admin.request.post(`${base}/${type.id}/templates`, {
    headers: h,
    data: {
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      startTime: "00:00",
      endTime: "24:00",
      slotMinutes: 30,
      capacity: 20,
      validFrom: "2026-01-01",
    },
  });
  await admin.request.post(`${base}/${type.id}/status`, { headers: h, data: { status: "ACTIVE" } });

  // A devotee books the next slot today (its gate is open: it opens 30 minutes before the slot).
  const avail = await (
    await admin.request.get(
      `${API}/v1/catalog/temples/${slug}/darshan-types/${type.id}/availability?date=${istDate(0)}`,
    )
  ).json();
  const slot = (avail.slots as { slotId: string }[])[0];
  test.skip(!slot, "No slot left today (the last half hour before midnight IST)");
  const devotee = await freshPage(browser);
  await devotee.goto(`${APP}/sign-in`);
  const devoteeEmail = uniq("pilgrim");
  await devotee.getByLabel("Email address").fill(devoteeEmail);
  await devotee.getByRole("button", { name: "Email me a code" }).click();
  const code1 = await latestEmail(devotee, devoteeEmail, /sign-in code/);
  await devotee.getByLabel("6-digit code").fill(/\b(\d{6})\b/.exec(code1)![1]!);
  await devotee.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(devotee.getByRole("heading", { name: "Find your temple" })).toBeVisible();
  const token = await devotee.evaluate(() => localStorage.getItem("mds.session"));
  const auth = { authorization: `Bearer ${token}` };
  const hold = await (
    await devotee.request.post(`${API}/v1/holds`, {
      headers: { ...auth, "Idempotency-Key": randomUUID() },
      data: { slotId: slot!.slotId, pax: 3 },
    })
  ).json();
  const booking = await (
    await devotee.request.post(`${API}/v1/bookings`, {
      headers: { ...auth, "Idempotency-Key": randomUUID() },
      data: {
        holdId: hold.id,
        attendees: [1, 2, 3].map((n) => ({ displayName: `Pilgrim ${n}`, ageBand: "ADULT" })),
      },
    })
  ).json();
  const pass = await (
    await devotee.request.get(`${API}/v1/bookings/${booking.ref}/pass`, { headers: auth })
  ).json();

  // Today's ticket is also the visit dashboard. Never display two QR codes at once.
  await devotee.goto(APP);
  const visit = devotee.getByTestId("next-visit");
  await expect(visit).toContainText("Darshan Day");
  await visit.click();
  await expect(devotee.getByTestId("darshan-day")).toContainText(templeName);
  const entry = devotee.getByRole("img", { name: "Entry pass QR code for booking " + booking.ref });
  await expect(entry).toBeVisible();
  await devotee.getByRole("tab", { name: "Queue", exact: true }).click();
  await expect(entry).toHaveCount(0);
  await devotee.getByRole("button", { name: "Join demo queue" }).click();
  await devotee.getByRole("button", { name: "Leave queue" }).click();
  await expect(devotee.getByRole("button", { name: "Join demo queue" })).toBeEnabled();
  await devotee.getByRole("tab", { name: "Visit guide" }).click();
  await expect(devotee.getByTestId("crowd-status")).toBeVisible();
  await devotee.getByRole("tab", { name: "Pass", exact: true }).click();
  await expect(entry).toBeVisible();
  await devotee.goto(APP + "/account");

  // The temple administrator opens the scanner in the app and saves today's list.
  const staff = await freshPage(browser);
  await staff.goto(`${APP}/sign-in`);
  // The administrator already received a console sign-in code: wait for the new one.
  const consoleCode = /\b(\d{6})\b/.exec(await latestEmail(staff, adminEmail, /sign-in code/))![1]!;
  await staff.getByLabel("Email address").fill(adminEmail);
  await staff.getByRole("button", { name: "Email me a code" }).click();
  await expect(staff.getByText(/We sent a code to/)).toBeVisible();
  let code2 = "";
  await expect
    .poll(async () => {
      code2 = await latestEmail(staff, adminEmail, /sign-in code/);
      return /\b(\d{6})\b/.exec(code2)![1] !== consoleCode;
    })
    .toBe(true);
  await staff.getByLabel("6-digit code").fill(/\b(\d{6})\b/.exec(code2)![1]!);
  await staff.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(staff.getByRole("heading", { name: "Find your temple" })).toBeVisible();
  await staff.goto(`${APP}/account`);
  await staff.getByRole("button", { name: "Scan passes at the gate" }).click();
  await staff.getByRole("button", { name: "Download today's list" }).click();
  await expect(staff.getByText(/Saved list for .*: 1 bookings/)).toBeVisible();

  // Online: the server decides. Admit one person by typed reference.
  await staff.getByLabel("Booking reference or pass code").fill(booking.ref);
  await staff.getByRole("button", { name: "Check", exact: true }).click();
  await expect(staff.getByTestId("scan-result").getByText("Valid pass")).toBeVisible();
  await expect(staff.getByText("Checked offline")).toHaveCount(0);
  await staff.getByRole("button", { name: "Admit" }).click();
  await expect(staff.getByText("Admitted 1")).toBeVisible();

  // Offline: the QR pass is verified on the phone and two more people are admitted locally.
  await staff.context().setOffline(true);
  await staff.getByLabel("Booking reference or pass code").fill(pass.token);
  await staff.getByRole("button", { name: "Check", exact: true }).click();
  await expect(staff.getByText("Checked offline")).toBeVisible();
  // Confirm the physical handover before permitting local entry.
  await staff.getByRole("button", { name: "Admit", exact: true }).click();
  await expect(staff.getByText("Pause all other lanes.", { exact: false })).toHaveCount(2);
  await expect(staff.getByText(/offline admissions waiting to be sent/)).toHaveCount(0);
  await staff.getByRole("button", { name: /I am the designated scanner/ }).click();
  await staff.getByRole("radio", { name: "2", exact: true }).click();
  await staff.getByRole("button", { name: "Admit" }).click();
  await expect(staff.getByText("Admitted 2 offline.", { exact: false })).toBeVisible();
  await expect(staff.getByText("1 offline admissions waiting to be sent")).toBeVisible();

  // Back online: the queue is sent and the server records everyone.
  await staff.context().setOffline(false);
  await staff.getByRole("button", { name: "Send now" }).click();
  await expect(staff.getByText("1 offline admissions sent to the temple's server.")).toBeVisible();
  const after = await (
    await devotee.request.get(`${API}/v1/bookings/${booking.ref}`, { headers: auth })
  ).json();
  expect(after.admitted).toBe(3);
});

test("Home limits initial crowd requests and ignores a late search response", async ({ browser }) => {
  const page = await freshPage(browser);
  const results = Array.from({ length: 8 }, (_, i) => ({
    id: randomUUID(),
    slug: "demo-" + i,
    name: "Demo Mandir " + i,
    bookingMode: "DEMO",
    city: "Pune",
    stateCode: "MH",
    shortDescription: "",
    image: null,
  }));
  const seen = new Set<string>();
  const headers = { "access-control-allow-origin": "*" };
  await page.route("**/v1/catalog/temples/*/crowd/outlook", (route) => {
    seen.add(route.request().url());
    return route.fulfill({ status: 404, headers, json: {} });
  });
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/catalog/temples?*", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    if (query === "first") await wait;
    await route.fulfill({ headers, json: { items: query ? [results[query === "first" ? 0 : 1]] : results } });
  });
  await page.goto(APP);
  const first = page.getByRole("link", { name: "Demo Mandir 0" });
  await expect(first).toBeVisible();
  await expect.poll(() => seen.size).toBe(6);
  await expect(page.getByRole("link", { name: "Demo Mandir 7" })).toHaveCount(0);
  await page.getByRole("button", { name: "Load more" }).click();
  await expect.poll(() => seen.size).toBe(8);
  const search = page.getByLabel("Search temples");
  const pending = page.waitForRequest((r) => new URL(r.url()).searchParams.get("q") === "first");
  await search.fill("first");
  await pending;
  await search.fill("second");
  const latest = page.getByRole("link", { name: "Demo Mandir 1" });
  await expect(latest).toBeVisible();
  const late = page.waitForResponse((r) => new URL(r.url()).searchParams.get("q") === "first");
  release();
  await (await late).finished();
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  await expect(first).toHaveCount(0);
  await expect(latest).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(first).toBeVisible();
  await expect(search).toHaveValue("");
  await page.close();
});

test("Darshan Day keeps the two QR codes separate, recovers offline and clears revoked access", async ({
  browser,
}) => {
  const p = await freshPage(browser);
  const ref = "DEMO123456",
    id = randomUUID(),
    slug = "visit-demo";
  const slot = {
    slotId: id,
    temple: { id, slug, name: "Visit Demo", bookingMode: "DEMO" },
    darshanType: { name: "Darshan" },
    localDate: istDate(0),
    startsAt: new Date(Date.now() - 60000).toISOString(),
    endsAt: new Date(Date.now() + 3600000).toISOString(),
    localStart: "10:00",
    localEnd: "11:00",
  };
  const booking = { ref, slot, pax: 2, admitted: 0, status: "CONFIRMED", attendees: [], amountPaise: 0 };
  let state: "online" | "offline" | "revoked" = "online";
  await p.addInitScript(() => localStorage.setItem("mds.session", "local-test-session"));
  await p.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,OPTIONS",
      "access-control-allow-headers": "authorization,content-type",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (state === "offline") return route.abort();
    const data = path.endsWith("/me")
      ? { name: "Test", memberships: [], platformRoles: [] }
      : state === "revoked"
        ? null
        : path.endsWith("/pass")
          ? { token: "TEST-ONLY", demo: true, validFrom: slot.startsAt, validUntil: slot.endsAt }
          : path.endsWith("/me/bookings")
            ? { items: [booking] }
            : path.includes("demo-queue")
              ? {
                  paused: false,
                  asOf: new Date().toISOString(),
                  mine: {
                    ticket: randomUUID(),
                    pax: 2,
                    number: 1,
                    state: "CALLED",
                    deadline: new Date(Date.now() + 600000).toISOString(),
                  },
                }
              : path.endsWith("/bookings/" + ref)
                ? booking
                : null;
    return route.fulfill({ status: data ? 200 : 404, headers, json: data ?? {} });
  });
  await p.goto(APP + "/bookings/" + ref);
  const entry = p.getByRole("img", { name: "Entry pass QR code for booking " + ref });
  const queue = p.getByRole("tab", { name: "Queue", exact: true });
  const token = p.getByRole("img", { name: "Scan demo token" });
  await expect(entry).toBeVisible();
  await p.getByRole("button", { name: /Queue.*Your turn/ }).click();
  await expect(queue).toHaveAttribute("aria-selected", "true");
  await expect(token).toBeVisible();
  await expect(entry).toHaveCount(0);
  await p.getByRole("tab", { name: "Pass", exact: true }).click();
  await expect(token).toHaveCount(0);
  state = "offline";
  await p.goto(APP);
  await p.getByTestId("next-visit").click();
  await expect(p.getByText(/You are offline. This pass was saved/)).toBeVisible();
  await expect(entry).toBeVisible();
  await expect(queue).toHaveCount(0);
  await p.getByRole("button", { name: "Enlarge entry pass" }).click();
  const enlarged = p.getByRole("dialog").locator(entry);
  await expect(enlarged).toBeVisible();
  await expect(enlarged.locator("path")).toHaveAttribute(
    "d",
    (await entry.first().locator("path").getAttribute("d"))!,
  );
  await p.getByRole("button", { name: "Close", exact: true }).click();
  state = "revoked";
  await p.getByRole("button", { name: "Try again" }).click();
  await expect(p.getByTestId("darshan-day")).toHaveCount(0);
  await expect(entry).toHaveCount(0);
  expect(await p.evaluate(() => localStorage.getItem("mds.passes"))).not.toContain(ref);
  await p.close();
});

test("Discovery saves locally, explains matches and sends only a confirmed plan to Narad", async ({
  browser,
}) => {
  const p = await freshPage(browser);
  const places = ["Alpha", "Beta", "Gamma"].map((name, i) => ({
    id: randomUUID(),
    name,
    slug: name.toLowerCase(),
    city: i === 2 ? "Nashik" : "Pune",
    deities: i === 2 ? ["Ganesh"] : ["Shiva"],
    stateCode: "MH",
    bookingMode: "INFO_ONLY",
    image: null,
    shortDescription: "",
  }));
  const from = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "authorization,content-type",
  };
  let sent = 0;
  await p.route("**/v1/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers });
    const { pathname: path, searchParams } = new URL(r.request().url());
    if (path.endsWith("/assistant/ask")) sent++;
    const data = path.endsWith("/temples")
      ? { items: places, total: places.length }
      : path.endsWith("/festivals")
        ? {
            items: [
              {
                name: "Temple festival",
                startsOn: from,
                endsOn: from,
                dateBasis: "EXPECTED",
                temples: [{ slug: "gamma" }],
              },
            ],
          }
        : path.endsWith("/trips/plan")
          ? {
              from,
              to: from,
              warnings: [],
              days: [
                {
                  date: from,
                  stops: places
                    .filter((x) => searchParams.get("temples")?.split(",").includes(x.slug))
                    .map((temple) => ({
                      temple,
                      opening: [],
                      calmer: { hours: [] },
                      festivals: [],
                      booking: { mode: "INFO_ONLY" },
                    })),
                },
              ],
            }
          : null;
    return r.fulfill({ headers, status: data ? 200 : 404, json: data ?? {} });
  });
  await p.goto(APP);
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await button("Save temple · Alpha").click();
  await expect(button("Saved · Alpha")).toBeVisible();
  await p.reload();
  await p.getByRole("tab", { name: "For you", exact: true }).click();
  await expect(p.getByText("Also in Pune")).toBeVisible();
  await expect(p.getByText(/Temple festival/)).toBeVisible();
  await button("Save temple · Beta").click();
  await p.getByRole("tab", { name: "Saved · 2" }).click();
  await button("Plan a trip").click();
  await button("One person more").click();
  await p.getByRole("radio", { name: "Extra rest" }).click();
  await button("Plan my trip").click();
  await expect(p.getByTestId("trip-plan")).toBeVisible();
  await button("Save route on this device").click();
  await expect(button("Remove saved route")).toBeVisible();
  await button("Ask Narad ji about this plan").click();
  await expect(p.getByText("1. Alpha", { exact: true })).toBeVisible();
  await expect(p.getByText("2. Beta", { exact: true })).toBeVisible();
  await expect(button("Plan Kashi tomorrow for 4 people with extra rest")).toHaveCount(0);
  await expect(p.getByRole("textbox")).toHaveValue("Help me plan darshan for these temples.");
  expect(sent).toBe(0);
  const request = p.waitForRequest((r) => r.url().endsWith("/assistant/ask") && r.method() === "POST");
  await button("Ask").click();
  expect((await request).postDataJSON().trip).toMatchObject({
    temples: ["alpha", "beta"],
    party: 2,
    pace: "relaxed",
  });
  await p.route("**/v1/**", (r) => r.abort());
  await p.goto(APP);
  const offline = p.getByTestId("offline-temples");
  await expect(offline.getByText("Alpha", { exact: true })).toBeVisible();
  await expect(offline.getByText("Gamma")).toHaveCount(0);
  await expect(offline.getByRole("link")).toHaveCount(0);
  await p.goto(APP + "/trip");
  await expect(p.getByText(/Alpha · Pune/)).toBeVisible();
  await button("Remove saved route").click();
  await p.reload();
  await expect(p.getByText(/Alpha · Pune/)).toHaveCount(0);
  await p.close();
});

test("Narad mobile prioritises saved temples, honours local mode and clears the conversation", async ({
  browser,
}) => {
  const p = await freshPage(browser);
  await p.addInitScript(() => localStorage.setItem("mds.saved-temples", JSON.stringify(["second"])));
  const requests: unknown[] = [];
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "authorization,content-type",
  };
  await p.route("**/v1/**", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/assistant/ask")) requests.push(req.postDataJSON());
    return route.fulfill({
      headers,
      json: path.endsWith("/capabilities")
        ? { cloudflare: true }
        : path.endsWith("/temples")
          ? {
              items: ["first", "second"].map((slug) => ({
                slug,
                name: slug === "second" ? "Lotus Mandir" : "Sun Mandir",
                stateCode: "MH",
                city: "Pune",
                deities: ["Shiva"],
                bookingMode: "DEMO",
              })),
            }
          : path.endsWith("/ask")
            ? {
                answer: "Opening times from the catalogue",
                locale: "en",
                temple: { slug: "second", name: "Lotus Mandir" },
                sections: [
                  {
                    title: "Timings",
                    lines: Array.from({ length: 30 }, (_, i) => "Sample line " + i),
                    tone: "normal",
                    source: { title: "Temple office", url: "https://example.org/timings", verifiedAt: null },
                  },
                ],
                actions: [],
                suggestions: [],
              }
            : { items: [] },
    });
  });
  await p.goto(APP + "/narad");
  const button = (name: string | RegExp) => p.getByRole("button", { name });
  await button(/Voice & privacy.*Automatic AI/).click();
  await button("Use local answers only").click();
  await expect(button("Allow automatic AI")).toBeVisible();
  await p.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await p.reload();
  await expect(button(/Voice & privacy.*Local answers/)).toBeVisible();
  await button("Choose a temple").click();
  const picker = p.getByRole("dialog");
  await expect(picker.getByRole("button", { name: /Mandir/ }).first()).toContainText("Lotus Mandir");
  await picker.getByLabel("Find a temple").fill("Lotus");
  await picker.getByRole("button", { name: /Lotus Mandir/ }).click();
  expect(requests).toHaveLength(0);
  await p.getByRole("textbox").fill("My draft");
  await button("Lotus Mandir timings today").click();
  await expect(p.getByText("Opening times from the catalogue")).toBeInViewport();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ temple: "second", locale: "en" });
  expect(requests[0]).not.toHaveProperty("allowAi");
  await expect(p.getByRole("textbox")).toHaveValue("My draft");
  await button("Saved · Lotus Mandir").click();
  await expect(button("Save temple · Lotus Mandir")).toBeVisible();
  await expect(p.getByRole("link", { name: /Temple office/ })).toBeVisible();
  await button("Start again").click();
  await expect(button("Choose a temple")).toBeVisible();
  await expect(p.getByText("Opening times from the catalogue")).toHaveCount(0);
  await expect(p.getByText(/Lotus Mandir/)).toHaveCount(0);
  await p.close();
});

test("Alert centre shows eligible visits, current offers and saved festivals only", async ({ browser }) => {
  const p = await freshPage(browser);
  await p.addInitScript(() => {
    localStorage.setItem("mds.session", "alerts-test");
    localStorage.setItem("mds.saved-temples", JSON.stringify(["saved"]));
  });
  const future = new Date(Date.now() + 7200000).toISOString();
  const past = new Date(Date.now() - 7200000).toISOString();
  const slot = {
    localDate: future.slice(0, 10),
    localStart: "11:00",
    localEnd: "12:00",
    temple: { name: "Demo Lotus", bookingMode: "DEMO" },
    darshanType: { name: "General Darshan" },
    startsAt: future,
    endsAt: new Date(Date.now() + 10800000).toISOString(),
  };
  const booking = { ref: "TEST123456", slot, pax: 3, admitted: 1, status: "CONFIRMED" };
  const offer = {
    id: "offer",
    slot: { ...slot, temple: { ...slot.temple, name: "Held temple" } },
    status: "OFFERED",
    offer: { expiresAt: future },
  };
  const festival = {
    id: "event",
    startsOn: future.slice(0, 10),
    endsOn: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    dateBasis: "EXPECTED",
    name: "Family festival",
    temples: [{ slug: "saved", name: "Saved temple" }],
  };
  let fail = false;
  await p.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,OPTIONS",
      "access-control-allow-headers": "authorization,content-type",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (fail && path.endsWith("/me/bookings")) return route.fulfill({ headers, status: 503, json: {} });
    const json = path.endsWith("/me")
      ? { memberships: [], name: "Test" }
      : path.endsWith("/me/bookings")
        ? {
            items: [
              booking,
              { ...booking, status: "CANCELLED_BY_TEMPLE", ref: "CANCEL1234" },
              { ...booking, admitted: 3, ref: "ADMIT12345" },
            ],
          }
        : path.endsWith("/waitlist")
          ? { items: [offer, { ...offer, id: "expired", offer: { expiresAt: past } }] }
          : path.endsWith("/festivals")
            ? { items: [festival, { ...festival, name: "Other event", temples: [{ slug: "other" }] }] }
            : path.endsWith("/facets")
              ? { deities: [] }
              : { items: [] };
    await route.fulfill({ headers, json });
  });
  await p.goto(APP);
  await p.getByRole("link", { name: "Alerts", exact: true }).click();
  // Expo can retain Home's next-visit shortcut behind the active Alerts screen.
  const agenda = p.getByTestId("alerts-screen");
  await expect(agenda).toBeVisible();
  await expect(agenda.getByText("Demo Lotus", { exact: true })).toHaveCount(1);
  await expect(agenda.getByText("Held temple", { exact: true })).toHaveCount(1);
  await expect(p.getByText(/Family festival/)).toBeVisible();
  await expect(p.getByText(/Other event/)).toHaveCount(0);
  await expect(p.getByTestId("reminders-card")).toHaveCount(0);
  fail = true;
  await p.reload();
  await expect(p.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(agenda.getByText("Demo Lotus", { exact: true })).toHaveCount(0);
  fail = false;
  await p.getByRole("button", { name: "Try again" }).click();
  await p.getByRole("link", { name: /Demo Lotus/ }).click();
  await expect(p).toHaveURL(/bookings\/TEST123456/);
  await p.close();
});

test("Family circle invites require consent and Narad receives only the confirmed trip", async ({
  browser,
}) => {
  const p = await freshPage(browser);
  const code = randomUUID(),
    id = randomUUID();
  const date = istDate(1);
  const guest = {
    id: randomUUID(),
    alias: "Guest",
    answer: "going",
    rest: true,
    signal: "none",
    at: null,
    suggestion: null,
    me: true,
    organiser: false,
    visit: null,
  };
  const owner = { ...guest, alias: "Host", id: randomUUID(), rest: false, me: false, organiser: true };
  let joined = false,
    updates = 0;
  await p.addInitScript(() => localStorage.setItem("mds.session", "fixture"));
  await p.route("**/v1/**", async (r) => {
    const req = r.request(),
      path = new URL(req.url()).pathname;
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,OPTIONS",
    };
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers });
    if (path.endsWith("/circle") && req.method() === "POST") {
      const body = req.postDataJSON();
      updates++;
      if (body.action === "join") {
        expect(body.code).toBe(code);
        joined = true;
      }
      if (body.action === "signal") guest.signal = body.signal;
      return r.fulfill({ headers, json: { invite: null } });
    }
    const circle = joined
      ? {
          id,
          version: id,
          meeting: "gate",
          plan: { temples: ["alpha"], date },
          members: [owner, guest],
          inviteUntil: null,
          asOf: new Date().toISOString(),
        }
      : null;
    const json = path.endsWith("/circle")
      ? { circle }
      : path.endsWith("/me")
        ? { name: "Guest", memberships: [], platformRoles: [] }
        : path.endsWith("/temples")
          ? { items: [{ slug: "alpha", name: "Alpha", bookingMode: "INFO_ONLY" }] }
          : { items: [] };
    return r.fulfill({ headers, json });
  });
  await p.goto(APP + "/circle?code=" + code);
  await p.getByLabel("Your nickname").fill("Guest");
  expect(updates).toBe(0);
  await p.getByRole("button", { name: "Join circle" }).click();
  await expect(p.getByText("2 of 2 going")).toBeVisible();
  await p.getByRole("tab", { name: "Members", exact: true }).click();
  await expect(p.getByRole("button", { name: "Invite one person" })).toHaveCount(0);
  await p.getByRole("tab", { name: "Our trip", exact: true }).click();
  await p.getByRole("button", { name: "Ask Narad ji about this plan" }).click();
  await expect(p.getByRole("textbox")).toHaveValue(
    "Help our family plan this journey with the selected pace and rest breaks.",
  );
  expect(updates).toBe(1);
  await p.close();
});
