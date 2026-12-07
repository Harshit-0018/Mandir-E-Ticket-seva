import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import {
  CONSOLE,
  DATABASE_URL,
  WEB,
  expectAccessible,
  freshPage,
  latestEmail,
  openTempleTab,
  pageErrors,
  signInViaUi,
  uniq,
} from "./helpers";

const OFFICIAL_BOOKING = "https://booking.example.org/darshan";
const today = new Date().toISOString().slice(0, 10);

async function fill(page: Page, label: string, value: string, nth = 0) {
  await page.getByLabel(label, { exact: true }).nth(nth).fill(value);
}

test("M2 journey: temple admin drafts content → reviewer approves → public page and search", async ({
  browser,
}) => {
  const suffix = randomUUID().slice(0, 6);
  const templeName = `E2E Kshetra ${suffix}`;
  const reviewerEmail = uniq("reviewer");
  const adminEmail = uniq("editor");
  execFileSync("node", ["apps/api/dist/cli/bootstrap-admin.main.js", reviewerEmail], {
    env: { ...process.env, DATABASE_URL },
  });

  // 1. Platform onboards a temple that books on its own official site.
  const reviewer = await freshPage(browser);
  await reviewer.goto(`${CONSOLE}/admin/temples`);
  await signInViaUi(reviewer, reviewerEmail);
  await expect(reviewer.getByRole("heading", { name: "Temples", level: 1 })).toBeVisible();
  await reviewer.getByLabel("Temple name").fill(templeName);
  const slug = await reviewer.getByLabel("URL slug").inputValue();
  await reviewer.getByLabel("Booking mode").selectOption("EXTERNAL_OFFICIAL");
  await reviewer.getByLabel("First administrator's email (optional)").fill(adminEmail);
  await reviewer.getByRole("button", { name: "Onboard a temple" }).click();
  await expect(reviewer.getByText(`${templeName} created.`)).toBeVisible();

  // Unpublished temples are invisible to the public.
  const visitor = await freshPage(browser);
  const hidden = await visitor.goto(`${WEB}/temples/${slug}`);
  expect(hidden?.status()).toBe(404);

  // 2. The temple administrator joins and fills in the content.
  const invitation = await latestEmail(reviewer, adminEmail, /#token=/);
  const link = /(http:\/\/localhost:3001\/invitations\/accept#token=[\w-]+)/.exec(invitation)![1]!;
  const editor = await freshPage(browser);
  await editor.goto(link);
  await signInViaUi(editor, adminEmail);
  await editor.getByRole("button", { name: "Go to workspace" }).click();
  await editor.getByRole("link", { name: "Content", exact: true }).click();
  await expect(editor.getByRole("heading", { name: `Temple content: ${templeName}` })).toBeVisible();
  await expect(editor.getByText("Not started")).toBeVisible();
  await expectAccessible(editor);

  await fill(editor, "Temple name", templeName);
  await fill(editor, "Short description", "A riverside temple used in automated tests.");
  await fill(editor, "About the temple", "This temple exists only inside the end-to-end test database.");
  await fill(editor, "Latitude", "25.3176");
  await fill(editor, "Longitude", "82.9739");
  await fill(editor, "Address", "Test Ghat Road");
  await fill(editor, "City or town", "Varanasi");
  await fill(editor, "District", "Varanasi");
  await editor.getByLabel("State or union territory").selectOption("UP");
  await fill(editor, "PIN code", "221001");
  await fill(editor, "Deities", "Shiva");

  await editor.getByRole("region", { name: "Timings" }).getByRole("button", { name: "+ Add" }).click();
  await fill(editor, "Label", "Morning darshan");
  await fill(editor, "Opens", "05:30");
  await fill(editor, "Closes", "11:30");

  await editor.getByLabel("Drinking water", { exact: true }).selectOption("yes");

  await editor.getByRole("region", { name: "Sources" }).getByRole("button", { name: "+ Add" }).click();
  await fill(editor, "Short id", "site");
  await fill(editor, "Title", "Official temple website");
  await fill(editor, "URL (optional)", "https://temple.example.org");
  await fill(editor, "Date checked", today);
  for (const section of ["about", "timings", "facilities", "location"]) {
    const row = editor.getByText(section, { exact: true }).locator("..");
    await row.getByLabel("Source").selectOption("site");
    await row.getByLabel("Verified on").fill(today);
  }

  await editor.getByRole("button", { name: "Save draft" }).click();
  await expect(editor.getByText("Draft saved.")).toBeVisible();
  await expect(editor.getByText("Draft", { exact: true })).toBeVisible();

  // 3. Submitting without the official booking link fails with a field-level explanation.
  await editor.getByRole("button", { name: "Submit for review" }).click();
  await expect(editor.getByRole("alert").filter({ hasText: "Fix these before submitting" })).toContainText(
    "links.officialBookingUrl",
  );
  await fill(editor, "Official booking page", OFFICIAL_BOOKING);
  const linksRow = editor.getByText("links", { exact: true }).locator("..");
  await linksRow.getByLabel("Source").selectOption("site");
  await linksRow.getByLabel("Verified on").fill(today);
  await editor.getByRole("button", { name: "Submit for review" }).click();
  await expect(editor.getByText("Submitted for review.")).toBeVisible();
  await expect(editor.getByText("Waiting for review", { exact: true })).toBeVisible();
  await expect(editor.getByRole("button", { name: "Withdraw from review" })).toBeVisible();
  await expect(editor.getByLabel("Temple name", { exact: true })).toBeDisabled();

  // 4. The reviewer sees the field changes and approves.
  await reviewer.goto(`${CONSOLE}/admin/reviews`);
  await expect(reviewer.getByRole("heading", { name: "Content reviews", level: 1 })).toBeVisible();
  await reviewer.getByRole("link", { name: `Review: ${templeName}` }).click();
  await expect(reviewer.getByRole("rowheader", { name: "links.officialBookingUrl" })).toBeVisible();
  await expect(reviewer.getByRole("cell", { name: OFFICIAL_BOOKING })).toBeVisible();
  await expectAccessible(reviewer);
  await reviewer.getByRole("button", { name: "Approve and publish" }).click();
  await expect(reviewer.getByText("Approved and published.")).toBeVisible();

  // 5. The public page shows the content, its provenance and the official booking link.
  //    The visitor's earlier 404 was cached; publishing expires it through the outbox → revalidation hook.
  await expect
    .poll(async () => (await visitor.goto(`${WEB}/temples/${slug}`))?.status(), { timeout: 20_000 })
    .toBe(200);
  await expect(visitor.getByRole("heading", { level: 1, name: templeName })).toBeVisible();
  const book = visitor.getByRole("link", { name: /Book on the official website/ });
  await expect(book).toHaveAttribute("href", OFFICIAL_BOOKING);
  await expect(book).toHaveAttribute("rel", /noopener/);
  await expect(visitor.getByText("Source: Official temple website").first()).toBeVisible();
  await openTempleTab(visitor, "Timings");
  await expect(visitor.getByRole("cell", { name: "5:30 AM – 11:30 AM" })).toBeVisible();
  await expect(visitor.locator('script[type="application/ld+json"]')).toHaveCount(1);
  await expectAccessible(visitor);

  // Search finds it, typo included, and filters by state.
  await visitor.goto(`${WEB}/temples?q=${encodeURIComponent(`kshetr ${suffix}`)}`);
  await expect(visitor.getByRole("link", { name: templeName })).toBeVisible();
  await expectAccessible(visitor);
  await visitor.goto(`${WEB}/temples?state=UP&q=${suffix}`);
  await expect(visitor.getByRole("link", { name: templeName })).toBeVisible();

  // 6. A later edit by platform staff is published (self-approval allowed for platform admins)
  //    and the cached public page refreshes through the outbox → revalidation hook.
  await reviewer.goto(`${CONSOLE}/admin/temples`);
  await reviewer.getByRole("link", { name: `Content: ${templeName}` }).click();
  await expect(reviewer.getByText("Published", { exact: true })).toBeVisible();
  await fill(reviewer, "Short description", "Updated description after review.");
  await reviewer.getByRole("button", { name: "Submit for review" }).click();
  await expect(reviewer.getByText("Submitted for review.")).toBeVisible();
  await reviewer.goto(`${CONSOLE}/admin/reviews`);
  await reviewer.getByRole("link", { name: `Review: ${templeName}` }).click();
  await expect(reviewer.getByRole("rowheader", { name: "texts.en.shortDescription" })).toBeVisible();
  await reviewer.getByRole("button", { name: "Approve and publish" }).click();
  await expect(reviewer.getByText("Approved and published.")).toBeVisible();

  await expect
    .poll(
      async () => {
        await visitor.goto(`${WEB}/temples/${slug}`);
        return visitor.getByText("Updated description after review.").count();
      },
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0);

  expect(pageErrors).toEqual([]);
});
