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
  openAccountMenu,
  openLanguageMenu,
  pageErrors,
  publishContent,
  signInViaUi,
  uniq,
} from "./helpers";

test("M8: about/privacy/terms in both languages, security headers, clean console, status page, mobile temple page", async ({
  browser,
}) => {
  // 1. Signed-out visitors: no failed requests in the browser console; every page is framed-proof.
  const visitor = await freshPage(browser);
  const consoleErrors: string[] = [];
  visitor.on("console", (m) => m.type() === "error" && consoleErrors.push(`${visitor.url()}: ${m.text()}`));
  const home = await visitor.goto(WEB);
  const headers = home!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  // Scripts run only with this response's nonce (ADR-043): no 'unsafe-inline', a fresh nonce per page.
  const scriptSrc = (h: Record<string, string>) =>
    h["content-security-policy"]!.split(";").find((d) => d.trim().startsWith("script-src"))!;
  expect(scriptSrc(headers)).toMatch(/'nonce-[A-Za-z0-9+/=]{20,}' 'strict-dynamic'/);
  expect(scriptSrc(headers)).not.toContain("unsafe-inline");
  const again = (await visitor.request.get(WEB)).headers();
  expect(scriptSrc(again)).not.toBe(scriptSrc(headers));
  const consoleHome = (await visitor.request.get(CONSOLE)).headers();
  expect(scriptSrc(consoleHome)).toMatch(/'nonce-/);
  expect(scriptSrc(consoleHome)).not.toContain("unsafe-inline");
  expect(headers["x-frame-options"]).toBe("DENY");
  await openAccountMenu(visitor);
  await expect(visitor.getByRole("link", { name: "Sign in" })).toBeVisible();

  // 2. Footer pages, English then Hindi.
  const footer = visitor.getByRole("navigation", { name: "About this site" });
  for (const [link, heading] of [
    ["About", "About Mandir Darshan Seva"],
    ["Privacy", "Privacy notice"],
    ["Terms", "Terms of use"],
  ] as const) {
    await footer.getByRole("link", { name: link, exact: true }).click();
    await expect(visitor.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    await expectAccessible(visitor);
  }
  await visitor.goto(`${WEB}/privacy`);
  await expect(visitor.getByText("We do not collect government ID numbers", { exact: false })).toBeVisible();
  await openLanguageMenu(visitor);
  await visitor.getByRole("link", { name: "हिन्दी में पढ़ें (Read in Hindi)" }).click();
  await expect(visitor).toHaveURL(`${WEB}/hi/privacy`);
  await expect(visitor.getByRole("heading", { name: "गोपनीयता सूचना", level: 1 })).toBeVisible();
  await expectAccessible(visitor);
  await visitor.goto(`${WEB}/hi/sign-in`);
  await expect(visitor.getByRole("link", { name: "गोपनीयता" }).first()).toHaveAttribute(
    "href",
    "/hi/privacy",
  );
  expect(consoleErrors).toEqual([]);

  // 3. Platform staff see the system status page.
  const platformEmail = uniq("m8platform");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", platformEmail], {
    env: { ...process.env, DATABASE_URL },
  });
  const platform = await freshPage(browser);
  await platform.goto(`${CONSOLE}/admin/system`);
  await signInViaUi(platform, platformEmail);
  await platform.getByRole("link", { name: "System status" }).click();
  await expect(platform.getByRole("heading", { name: "System status", level: 1 })).toBeVisible();
  await expect(platform.getByText("Database (PostgreSQL)")).toBeVisible();
  await expect(platform.getByRole("listitem").filter({ hasText: "Database (PostgreSQL)" })).toContainText(
    "Working",
  );
  await expect(platform.getByRole("listitem").filter({ hasText: "Emails and page refresh" })).toContainText(
    "On time",
  );
  await expectAccessible(platform);

  // 4. A demo temple with simulated crowd history reads well on a 320 px phone (no sideways scrolling).
  const name = `E2E Phone Mandir ${randomUUID().slice(0, 6)}`;
  const adminEmail = uniq("m8admin");
  await platform.goto(`${CONSOLE}/admin/temples`);
  await platform.getByLabel("Temple name").fill(name);
  const slug = await platform.getByLabel("URL slug").inputValue();
  await platform.getByLabel("Booking mode").selectOption("DEMO");
  await platform.getByLabel("First administrator's email (optional)").fill(adminEmail);
  await platform.getByRole("button", { name: "Onboard a temple" }).click();
  await expect(platform.getByText(`${name} created.`)).toBeVisible();
  const temples = await (await platform.request.get(`${API}/v1/admin/temples`)).json();
  const templeId = (temples.items as { id: string; slug: string }[]).find((x) => x.slug === slug)!.id;
  await publishContent(platform, templeId, name);
  const invitation = await latestEmail(platform, adminEmail, /#token=/);
  const admin = await freshPage(browser);
  await admin.goto(/(http:\/\/localhost:3001\/invitations\/accept#token=[\w-]+)/.exec(invitation)![1]!);
  await signInViaUi(admin, adminEmail);
  await admin.getByRole("button", { name: "Go to workspace" }).click();
  await expect(admin.getByRole("link", { name: "Reports", exact: true })).toBeVisible();
  const sim = await admin.request.post(`${API}/v1/temples/${templeId}/crowd/simulate`, {
    headers: { origin: CONSOLE },
    data: { days: 14 },
  });
  expect(sim.ok()).toBe(true);

  const phone = await browser.newContext({ viewport: { width: 320, height: 700 } });
  const p = await phone.newPage();
  for (const path of [`/temples/${slug}?tab=crowd`, `/hi/temples/${slug}?tab=crowd`]) {
    await expect.poll(async () => (await p.goto(`${WEB}${path}`))?.status(), { timeout: 20_000 }).toBe(200);
    await expect(p.getByRole("table").first()).toBeVisible();
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
  }
  await phone.close();

  expect(pageErrors).toEqual([]);
});
