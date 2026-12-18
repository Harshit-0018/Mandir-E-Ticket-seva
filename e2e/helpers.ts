import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page } from "@playwright/test";

export const API = "http://localhost:4000";
export const CONSOLE = "http://localhost:3001";
export const WEB = "http://localhost:3000";
export const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://mds:mds@localhost:5432/mds_dev";
export const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export const uniq = (label: string) => `${label}-${randomUUID().slice(0, 8)}@e2e.example`;

export async function latestEmail(page: Page, to: string, contains: RegExp) {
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

export async function signInViaUi(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Sign in to the console" })).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  const mail = await latestEmail(page, email, /is your Mandir Darshan Seva sign-in code/);
  const otp = /\b(\d{6})\b/.exec(mail)![1]!;
  await page.getByLabel("6-digit code").fill(otp);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function expectAccessible(page: Page) {
  // Next.js streams page metadata, so the <title> can arrive a moment after the content; scan once it is there.
  await page.waitForFunction(() => document.title.trim().length > 0, undefined, { timeout: 10_000 });
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
}

export const pageErrors: string[] = [];

export async function freshPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (err) => pageErrors.push(`${page.url()}: ${err.message}`));
  return page;
}

/** IST calendar date `days` from now, as YYYY-MM-DD. */
export const istDate = (days: number) =>
  new Date(Date.now() + 330 * 60_000 + days * 86_400_000).toISOString().slice(0, 10);
const chipFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
export const chipLabel = (iso: string) => chipFmt.format(new Date(`${iso}T00:00:00Z`));

/** Publishes minimal verified content through the real review API so the temple becomes public. */
export async function publishContent(reviewer: Page, templeId: string, name: string) {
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

/** Opens the header's language menu (globe button), in any of the site's languages. */
export async function openLanguageMenu(page: Page) {
  const trigger = page.getByRole("button", { name: /^(Languages|भाषाएँ|மொழிகள்|భాషలు):/ });
  // A click on the server-rendered header can precede hydration. Require the menu to actually open.
  await expect(async () => {
    if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

/**
 * The header's main navigation. On phones and tablets it sits behind the "Menu" button, which is opened
 * first; on desktop the links are in the header row.
 */
export async function mainNav(page: Page, name: string | RegExp = /^(Main|मुख्य|முதன்மை|ప్రధాన)$/) {
  const menu = page.getByRole("button", { name: /^(Menu|मेनू|பட்டியல்|మెనూ)$/ });
  if (await menu.isVisible()) {
    if ((await menu.getAttribute("aria-expanded")) !== "true") await menu.click();
  }
  return page.getByRole("navigation", { name });
}

/** Opens the header's round account menu. */
export async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: /^(Account|खाता|கணக்கு|ఖాతా)$/ }).click();
}

/** Opens one section of a temple page (About, Book darshan, Crowd, Timings, Rules & dress code). */
export async function openTempleTab(page: Page, name: string | RegExp) {
  await page
    .getByRole("navigation", { name: /^(Temple sections|मंदिर के अनुभाग|கோயில் பகுதிகள்)$/ })
    .getByRole("link", { name, exact: typeof name === "string" })
    .click();
}
