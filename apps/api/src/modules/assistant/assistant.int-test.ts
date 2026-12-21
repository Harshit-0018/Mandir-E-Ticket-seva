import { NaradReply } from "@mds/contracts";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootstrapPlatformAdmin } from "../../cli/bootstrap-admin.js";
import { seedRealTemples } from "../../cli/seed-temples.js";
import {
  flushDirectoryEvents,
  DATABASE_URL,
  type Harness,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";
import { FestivalService } from "../calendar/index.js";

describe("Narad ji (POST /v1/assistant/ask)", () => {
  let h: Harness;
  let api: ReturnType<typeof request>;
  const ask = async (body: Record<string, unknown>) =>
    NaradReply.parse((await api.post("/v1/assistant/ask").send(body).expect(200)).body);

  beforeAll(async () => {
    h = await startHarness();
    const email = uniqueEmail("narad");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    await seedRealTemples(h.app, {
      userId,
      email,
      name: "Narad",
      platformRoles: ["platform_admin" as const],
    });
    await flushDirectoryEvents(h);
    await h.app.get(FestivalService).load();
    api = request(h.app.getHttpServer());
  });
  afterAll(() => h.close());
  it("asks for a missing date once and plans for chaar log without inventing crowd data", async () => {
    const r = await ask({
      question:
        "Kashi mein mummy papa ke saath darshan karne jana hai. Hum chaar log hain aur humein aaram se bina zyada bheed ke darshan karne hain. Ek comfortable plan bana do",
    });
    expect(r.trip).toMatchObject({ party: 4, pendingDate: true, pace: "relaxed" });
    expect(r.answer).toContain("kis din");
    expect(r.actions).toEqual([]);
    const follow = await ask({ question: "Kal shaam 5 baje tak", trip: r.trip });
    expect(follow.trip).toMatchObject({ party: 4, end: "17:00" });
    expect(follow.answer).toContain("bharosemand andaaza nahi");
    expect(follow.actions.some((a) => a.kind === "book")).toBe(false);
  });
  it("preserves two days, group and access needs through preparation and nearby questions", async () => {
    const first = await ask({ question: "Mummy papa ko Kashi le jaana hai, 2 din ka plan bana do" });
    expect(first.trip?.pendingDate).toBe(true);
    const plan = await ask({ question: "Agle Saturday, 4 log", trip: first.trip });
    expect(plan.trip).toMatchObject({ party: 4, pace: "relaxed" });
    expect(Date.parse(plan.trip!.to!) - Date.parse(plan.trip!.from)).toBe(86400000);
    expect(plan.answer).toContain("2 din");
    const moved = await ask({ question: "Move it a day later", trip: plan.trip });
    expect(Date.parse(moved.trip!.from) - Date.parse(plan.trip!.from)).toBe(86400000);
    expect(Date.parse(moved.trip!.to!) - Date.parse(plan.trip!.to!)).toBe(86400000);
    const prep = await ask({ question: "What should I bring?", trip: plan.trip });
    expect(prep.intents).toContain("DRESS");
    expect(prep.intents).toContain("ACCESSIBILITY");
    const near = await ask({ question: "Nearby temples", trip: plan.trip });
    expect(near.answer).toContain("50 km");
    expect(near.actions.every((a) => a.kind === "temple" && !a.href.includes(plan.trip!.temples[0]!))).toBe(
      true,
    );
    const back = await ask({ question: "Show my plan", trip: plan.trip });
    expect(back.trip).toEqual(plan.trip);
    const access = await ask({
      question: "Papa zyada chal nahi sakte",
      trip: { ...plan.trip, pace: "early" },
    });
    expect(access.trip?.pace).toBe("relaxed");
    expect(access.sections.length).toBeGreaterThan(back.sections.length);
  });
  it("keeps only the supplied plan and rejects unsafe edits", async () => {
    const first = await ask({ question: "Kaashi jana hai next Monday mummy papa ke saath" });
    expect(first.trip).toMatchObject({ pace: "relaxed", temples: ["kashi-vishwanath-temple-varanasi"] });
    const second = await ask({ question: "4 log, finish by 5 pm", trip: first.trip });
    expect(second.trip).toMatchObject({ from: first.trip!.from, party: 4, end: "17:00", pace: "relaxed" });
    const edited = await ask({ question: "Start earlier", trip: second.trip });
    expect(edited.actions.find((a) => a.kind === "trip")?.href).toContain("end=17%3A00&party=4&pace=early");
    expect(edited.actions.some((a) => a.kind === "book")).toBe(false);
    const bad = await ask({ question: "25 people", trip: edited.trip });
    expect(bad.trip).toEqual(edited.trip);
    expect(bad.actions).toEqual([]);
    expect((await ask({ question: "4 log" })).trip).toBeUndefined();
  });

  it("answers timings for a temple named in Hinglish, citing the verified source", async () => {
    const r = await ask({ question: "Kashi Vishwanath ka timing kya hai aaj?" });
    expect(r.temple?.slug).toBe("kashi-vishwanath-temple-varanasi");
    expect(r.intents).toContain("TIMINGS");
    expect(r.understoodBy).toBe("rules");
    expect(r.sections[0]!.source?.url).toMatch(/^https:\/\//);
    expect(r.actions[0]).toMatchObject({ kind: "temple", href: "/temples/kashi-vishwanath-temple-varanasi" });
  });

  it("never invents a live crowd figure when no report exists", async () => {
    const r = await ask({ question: "Is Tirupati crowded now?" });
    expect(r.temple?.slug).toBe("tirumala-venkateswara-temple");
    expect(r.answer).toMatch(/cannot tell you how crowded/);
    expect(r.answer).not.toMatch(/\d+ to \d+ minutes/);
  });

  it("links out for official-only temples and does not offer to book here", async () => {
    const r = await ask({ question: "how do I book darshan", temple: "tirumala-venkateswara-temple" });
    expect(r.answer).toMatch(/official website/);
    expect(r.actions.some((a) => a.kind === "official" && a.href.startsWith("https://"))).toBe(true);
    expect(r.actions.some((a) => a.kind === "book")).toBe(false);
  });

  it("answers festival dates in Hindi from the calendar", async () => {
    const r = await ask({ question: "दिवाली 2027 कब है?" });
    expect(r.locale).toBe("hi");
    expect(r.answer).toContain("2027");
    expect(r.answer).toContain("दीपावली");
    expect(r.sections[0]!.source?.url).toMatch(/drikpanchang\.com.+year=2027/);
  });

  it("asks which temple when needed, and admits what it does not understand", async () => {
    const which = await ask({ question: "What should I wear?" });
    expect(which.temple).toBeNull();
    expect(which.answer).toMatch(/Which temple/);
    expect(which.suggestions.length).toBeGreaterThan(0);

    const none = await ask({ question: "qwerty zxcv" });
    expect(none.understoodBy).toBe("none");

    // Just a temple's name gives the essentials.
    const somnath = await ask({ question: "Somnath" });
    expect(somnath.intents).toEqual(expect.arrayContaining(["TIMINGS", "CROWD", "BOOKING"]));
  });

  it("rejects bad input", async () => {
    await api.post("/v1/assistant/ask").send({ question: "" }).expect(400);
    await api
      .post("/v1/assistant/ask")
      .send({ question: "x".repeat(501) })
      .expect(400);
    await api.post("/v1/assistant/ask").send({ question: "hi", extra: 1 }).expect(400);
  });
});
