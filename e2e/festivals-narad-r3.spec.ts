import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { DATABASE_URL, WEB, expectAccessible, freshPage, mainNav, openLanguageMenu } from "./helpers";

test("Narad keeps family preferences, edits the plan and forgets it on reset", async ({ browser }) => {
  const page = await freshPage(browser);
  await page.goto(WEB + "/narad");
  const input = page.locator("#narad-question");
  const send = async (q: string) => {
    await input.fill(q);
    await input.press("Enter");
  };
  await send("Plan a trip to Demo Ganesh Mandir Pune tomorrow with my parents");
  await expect(page.getByText("Extra rest", { exact: true })).toBeVisible();
  await send("4 log, finish by 5 pm");
  await expect(page.getByText("Travellers · 4", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start earlier" }).last().click();
  const link = page.getByRole("link", { name: "Open the full plan" }).last();
  await expect(link).toHaveAttribute("href", /end=17%3A00&party=4&pace=early/);
  await page
    .getByText(/Before you leave/)
    .last()
    .click();
  await page.getByRole("checkbox", { name: "Save directions and any required passes" }).check();
  await page.getByRole("button", { name: "What should I bring?" }).last().click();
  await page.getByRole("button", { name: "Show my plan" }).last().click();
  await expect(page.getByText(/Before you leave.*1\//).last()).toBeVisible();
  await expect(link).toHaveAttribute("href", /end=17%3A00&party=4&pace=early/);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Start again" }).click();
  const request = page.waitForRequest((r) => r.url().includes("/assistant/ask") && r.method() === "POST");
  await send("Hello");
  expect((await request).postDataJSON()).not.toHaveProperty("trip");
  await page.close();
});

test("Narad automatically helps, remembers a Hinglish group and honours local privacy", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  await page.route("**/v1/assistant/capabilities", (r) => r.fulfill({ json: { cloudflare: true } }));
  await page.goto(WEB + "/narad");
  const privacy = page.getByText("AI is automatic · Privacy settings", { exact: true });
  await expect(privacy).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  const ask = async (question: string) => {
    const next = page.waitForRequest((r) => r.url().includes("/assistant/ask") && r.method() === "POST");
    await page.locator("#narad-question").fill(question);
    await page.locator("#narad-question").press("Enter");
    return (await next).postDataJSON();
  };
  expect(
    (await ask("Demo Ganesh Mandir Pune jana hai mummy papa ke saath, hum chaar log hain. Plan bana do"))
      .allowAi,
  ).toBe(true);
  await expect(page.getByText(/Aap 4 logon ke liye.*kis din/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the full plan" })).toHaveCount(0);
  await privacy.click();
  await page.getByRole("button", { name: "Use local answers only" }).click();
  const body = await ask("Kal shaam 5 baje tak");
  expect(body.allowAi).toBeFalsy();
  expect(body.trip.party).toBe(4);
  await expect(page.getByRole("link", { name: "Open the full plan" })).toHaveAttribute(
    "href",
    /end=17%3A00&party=4&pace=relaxed/,
  );
  await expectAccessible(page);
  await page.reload();
  await expect(page.getByText("Local answers only · Privacy settings", { exact: true })).toBeVisible();
  await page.close();
});

test.beforeAll(() => {
  // The festival calendar and the demo temples are loaded by the deploy scripts; load them here the same way.
  // (Real temples are not loaded in E2E: their Commons photos would make tests depend on the internet.)
  for (const cli of ["seed-demo", "seed-festivals"]) {
    execFileSync("node", [`apps/api/dist/cli/${cli}.main.js`], {
      env: {
        ...process.env,
        DATABASE_URL,
        NODE_ENV: "test",
        LOG_LEVEL: "warn",
        AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-000001",
        EMAIL_TRANSPORT: "capture",
      },
    });
  }
});

test("R3: festival calendar 2026–2028 in English and Hindi, on the home and temple pages", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  await page.goto(WEB);
  await (await mainNav(page)).getByRole("link", { name: "Festivals" }).click();
  await expect(page.getByRole("heading", { name: "Festival calendar", level: 1 })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Choose a year" })
    .getByRole("link", { name: "2027", exact: true })
    .click();
  await expect(page.getByRole("link", { name: "2027", exact: true })).toHaveAttribute("aria-current", "page");
  // Year → month → festival: the calendar opens one month at a time, a festival opens its details.
  await page.getByRole("navigation", { name: "Choose a month" }).getByRole("link", { name: /^Oct/ }).click();
  await expect(page.getByRole("heading", { name: "October 2027", level: 2 })).toBeVisible();
  await page
    .getByRole("table", { name: "October 2027" })
    .getByRole("link", { name: /^Diwali/ })
    .first()
    .click();
  const diwali = page.getByRole("article").filter({ has: page.getByRole("heading", { name: /^Diwali/ }) });
  await expect(diwali).toContainText("29 October 2027");
  await expect(diwali).toContainText("Panchang date");
  await expect(diwali.getByRole("link", { name: /Source: Drik Panchang/ })).toHaveAttribute(
    "href",
    /drikpanchang\.com.+year=2027/,
  );
  await expectAccessible(page);

  await page.goto(`${WEB}/hi/festivals?year=2028`);
  await expect(page.getByRole("heading", { name: "त्योहार कैलेंडर", level: 1 })).toBeVisible();
  await expectAccessible(page);

  // A temple page offers Narad ji for questions about that temple.
  await page.goto(`${WEB}/temples/demo-shiva-temple-varanasi`);
  await page.getByRole("link", { name: "Ask Narad ji about this temple" }).click();
  await expect(page.getByText(/Asking about Demo Shiva Temple/)).toBeVisible();
  await page.close();
});

test("R3: Narad ji answers from verified data, in large text, in English and Hindi", async ({ browser }) => {
  const page = await freshPage(browser);
  await page.goto(WEB);
  await expect(page.getByRole("heading", { name: "Meet Narad ji, your pilgrimage helper" })).toBeVisible();
  await page.getByRole("link", { name: "Ask Narad ji", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Narad ji", level: 1 })).toBeVisible();
  await expectAccessible(page);

  // A tap on a ready-made question about a festival.
  await page.getByRole("button", { name: "What is the next festival?" }).click();
  const answers = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "Narad ji says" }) });
  await expect(
    answers
      .last()
      .getByRole("link", { name: /^Source:/ })
      .first(),
  ).toHaveAttribute("href", /drikpanchang\.com|^https:\/\//);
  await expect(page.getByRole("heading", { name: "Narad ji says" }).last()).toBeFocused();

  // A temple question: timings from its verified content.
  await page.getByLabel("Your question").fill("Demo Ganesh Mandir timings today");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(answers.last()).toContainText("Demo Ganesh Mandir");
  await expect(answers.last()).toContainText("Darshan timings");

  // Crowd data for a demo temple is simulated, and Narad ji says so (or that there is no report).
  await page.getByRole("button", { name: /crowded now\?$/ }).click();
  await expect(answers.last()).toContainText(/SIMULATED DEMO data|cannot tell you how crowded/);

  // Booking at a demo temple is labelled as not real.
  await page.getByLabel("Your question").fill("how do I book darshan");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(answers.last()).toContainText("bookings here are not real");

  // Typed festival question.
  await page.getByLabel("Your question").fill("When is Diwali 2027?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(/is on 29 October 2027/).first()).toBeVisible();
  await expectAccessible(page);

  // A month: every festival in it, with dates.
  await page.getByLabel("Your question").fill("Which festivals are in October 2027?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(answers.last()).toContainText(/festivals? in October 2027/);
  await expect(answers.last()).toContainText("Diwali");

  // Hindi.
  await page.goto(`${WEB}/hi/narad`);
  await page.getByRole("button", { name: "दिवाली 2027 कब है?" }).click();
  await expect(page.getByText(/दीपावली.*2027/).first()).toBeVisible();
  await expectAccessible(page);
  await page.close();
});

test("R2: the website in Tamil — language switch, festivals and Narad ji", async ({ browser }) => {
  // Walks several full pages in a second script; on busy CI machines it needs more than the default minute.
  test.slow();
  const page = await freshPage(browser);
  await page.goto(WEB);
  await openLanguageMenu(page);
  await page.getByRole("link", { name: "தமிழில் படிக்க (Read in Tamil)" }).click();
  await expect(page).toHaveURL(/\/ta$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  await expect(
    page.getByRole("heading", { name: "கோயிலை அடையும் முன்பே உங்கள் பயணம் தொடங்குகிறது.", level: 1 }),
  ).toBeVisible();
  await expectAccessible(page);

  await (await mainNav(page, "முதன்மை")).getByRole("link", { name: "திருவிழாக்கள்" }).click();
  await expect(page.getByRole("heading", { name: "திருவிழா நாட்காட்டி", level: 1 })).toBeVisible();
  await page.goto(`${WEB}/ta/festivals?year=2027&month=10`);
  await expect(page.getByRole("link", { name: /^தீபாவளி/ }).first()).toBeVisible();
  await expectAccessible(page);

  await page.goto(`${WEB}/ta/narad`);
  await page.getByRole("button", { name: "2027 தீபாவளி எப்போது?" }).click();
  await expect(page.getByRole("heading", { name: "நாரதர் சொல்வது" })).toBeFocused();
  await expect(page.getByText(/தீபாவளி.*2027/).first()).toBeVisible();
  await expectAccessible(page);

  // Back to English from Tamil keeps the page.
  await openLanguageMenu(page);
  await page.getByRole("link", { name: "Read in English" }).click();
  await expect(page).toHaveURL(/\/narad$/);
  await page.close();
});

test("R4: the website in Telugu — language switch, festivals and Narad ji", async ({ browser }) => {
  // Walks several full pages in a second script; on busy CI machines it needs more than the default minute.
  test.slow();
  const page = await freshPage(browser);
  await page.goto(WEB);
  await openLanguageMenu(page);
  await page.getByRole("link", { name: "తెలుగులో చదవండి (Read in Telugu)" }).click();
  await expect(page).toHaveURL(/\/te$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "te");
  await expect(
    page.getByRole("heading", { name: "ఆలయానికి చేరక ముందే మీ యాత్ర మొదలవుతుంది.", level: 1 }),
  ).toBeVisible();
  await expectAccessible(page);

  await (await mainNav(page, "ప్రధాన")).getByRole("link", { name: "పండుగలు" }).click();
  await expect(page.getByRole("heading", { name: "పండుగల క్యాలెండర్", level: 1 })).toBeVisible();
  await page.goto(`${WEB}/te/festivals?year=2027&month=10`);
  await expect(page.getByRole("link", { name: /^దీపావళి/ }).first()).toBeVisible();
  await expectAccessible(page);

  await page.goto(`${WEB}/te/narad`);
  await page.getByRole("button", { name: "2027 దీపావళి ఎప్పుడు?" }).click();
  await expect(page.getByRole("heading", { name: "నారదుడు చెబుతున్నారు" })).toBeFocused();
  await expect(page.getByText(/దీపావళి.*2027/).first()).toBeVisible();
  await expectAccessible(page);

  await openLanguageMenu(page);
  await page.getByRole("link", { name: "Read in English" }).click();
  await expect(page).toHaveURL(/\/narad$/);
  await page.close();
});
