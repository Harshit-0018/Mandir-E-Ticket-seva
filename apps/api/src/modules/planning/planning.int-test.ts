import { BestTimeToVisit, NaradReply, TripPlan } from "@mds/contracts";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootstrapPlatformAdmin } from "../../cli/bootstrap-admin.js";
import { seedDemoCrowd, seedDemoSchedules, seedDemoTemples } from "../../cli/seed-demo.js";
import { seedRealTemples } from "../../cli/seed-temples.js";
import {
  flushDirectoryEvents,
  DATABASE_URL,
  type Harness,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";
import { FestivalService } from "../calendar/index.js";
import { istToday } from "../scheduling/index.js";

describe("trip planner and best time to visit (ADR-044)", () => {
  let h: Harness;
  let api: ReturnType<typeof request>;
  const today = istToday(new Date());
  const plus = (n: number) =>
    new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    h = await startHarness();
    const email = uniqueEmail("planner");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    const actor = { userId, email, name: "Planner", platformRoles: ["platform_admin" as const] };
    await seedRealTemples(h.app, actor);
    await flushDirectoryEvents(h);
    await seedDemoTemples(h.app, actor);
    await seedDemoSchedules(h.app, actor);
    await seedDemoCrowd(h.app, actor);
    await h.app.get(FestivalService).load();
    api = request(h.app.getHttpServer());
  });
  afterAll(() => h.close());

  it("orders temples by distance, puts them on days and labels everything honestly", async () => {
    const res = await api
      .get("/v1/trips/plan")
      .query({
        temples:
          "baba-baidyanath-dham-deoghar,shri-ram-janmabhoomi-mandir-ayodhya,kashi-vishwanath-temple-varanasi",
        from: plus(1),
        to: plus(5),
      })
      .expect(200);
    const plan = TripPlan.parse(res.body);
    const order = plan.days.flatMap((d) => d.stops.map((s) => s.temple.slug));
    // Kashi lies between Ayodhya and Deoghar, so it must be in the middle.
    expect(order[1]).toBe("kashi-vishwanath-temple-varanasi");
    expect(plan.daysNeeded).toBeGreaterThanOrEqual(2);
    expect(plan.spareDays).toBe(5 - plan.daysNeeded);
    for (const d of plan.days)
      for (const s of d.stops) {
        // No crowd data for real temples: the plan must say so rather than guess.
        expect(s.calmer.basis).toBe("NONE");
        expect(s.calmer.hours).toEqual([]);
        expect(s.booking.slots).toEqual([]);
      }
    const kashi = plan.days.flatMap((d) => d.stops).find((s) => s.temple.slug.startsWith("kashi"))!;
    expect(kashi.booking.mode).toBe("EXTERNAL_OFFICIAL");
    expect(kashi.booking.officialUrl).toMatch(/^https:\/\//);
    const legs = [
      ...plan.days.map((d) => d.travel),
      ...plan.days.flatMap((d) => d.stops.map((x) => x.travel)),
    ].filter((l) => l !== null);
    expect(legs).toHaveLength(2);
    for (const l of legs) expect(l.roadKmApprox).toBeGreaterThan(l.km);
    expect(plan.totalKmApprox).toBe(legs.reduce((t, l) => t + l.roadKmApprox, 0));
  });

  it("offers calmer bookable slots with the data class for demo temples", async () => {
    const res = await api
      .get("/v1/trips/plan")
      .query({ temples: "demo-shiva-temple-varanasi,kashi-vishwanath-temple-varanasi", from: plus(1) })
      .expect(200);
    const plan = TripPlan.parse(res.body);
    const demo = plan.days
      .flatMap((d) => d.stops)
      .find((s) => s.temple.slug === "demo-shiva-temple-varanasi")!;
    expect(demo.calmer.basis).not.toBe("NONE");
    expect(demo.calmer.dataClass).toBe("SIMULATED");
    expect(demo.booking.slots.length).toBeGreaterThan(0);
    expect(plan.warnings.some((w) => w.code === "DEMO_TEMPLE")).toBe(true);
    // Same city: both on one day, with a short leg between them.
    expect(plan.days).toHaveLength(1);
    expect(plan.requestedTo).toBeNull();
  });

  it("personalises arrival times without implying a reservation or inventing data", async () => {
    const query = {
      temples: "demo-ganesh-mandir-pune",
      from: plus(1),
      pace: "early",
      party: 2,
      start: "07:30",
      end: "11:00",
    };
    const get = async (fields: Record<string, string | number>) => {
      const res = await api
        .get("/v1/trips/plan")
        .query({ ...query, ...fields })
        .expect(200);
      return TripPlan.parse(res.body).days[0]!.stops[0]!;
    };
    const demo = await get({});
    expect(demo.visit).toMatchObject({
      arrive: "07:30",
      leaveBy: "10:30",
      basis: "SLOT",
      groupTooLarge: false,
    });
    expect(demo.booking.slots.every((s) => s.localStart >= "07:30" && s.localStart <= "08:00")).toBe(true);
    expect(demo.calmer.hours.every((h) => h.hour === 8)).toBe(true);
    expect(demo.calmer.sourceIds?.length).toBeGreaterThan(0);
    expect(demo.calmer.dataClass).toBe("SIMULATED");
    const large = await get({ party: 20 });
    expect(large.visit?.groupTooLarge).toBe(true);
    expect(large.booking.slots).toEqual([]);
    const short = await get({ end: "08:00" });
    expect(short.visit).toMatchObject({ arrive: null, basis: "NO_FIT" });
    expect(short.booking.slots).toEqual([]);
    const real = await get({ temples: "kashi-vishwanath-temple-varanasi" });
    expect(real.calmer.hours).toEqual([]);
    expect(real.booking.mode).toBe("EXTERNAL_OFFICIAL");
    await api
      .get("/v1/trips/plan")
      .query({ ...query, end: "07:00" })
      .expect(400);
  });

  it("gives a long journey its own day and warns when the dates are too short", async () => {
    const res = await api
      .get("/v1/trips/plan")
      .query({
        temples: "kashi-vishwanath-temple-varanasi,meenakshi-amman-temple-madurai",
        from: plus(2),
        to: plus(2),
      })
      .expect(200);
    const plan = TripPlan.parse(res.body);
    expect(plan.days.some((d) => d.travel?.long)).toBe(true);
    expect(plan.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(["NOT_ENOUGH_DAYS", "LONG_JOURNEY"]),
    );
    expect(plan.days.filter((d) => d.beyondRequested).length).toBeGreaterThan(0);
  });

  it("moves a visit off a day the temple is closed (Akshardham on Monday)", async () => {
    let monday = plus(1);
    while (new Date(`${monday}T00:00:00Z`).getUTCDay() !== 1)
      monday = new Date(Date.parse(`${monday}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const res = await api
      .get("/v1/trips/plan")
      .query({ temples: "swaminarayan-akshardham-delhi", from: monday })
      .expect(200);
    const plan = TripPlan.parse(res.body);
    const day = plan.days.find((d) => d.stops.length)!;
    expect(day.weekday).toBe(2);
    expect(plan.warnings.some((w) => w.code === "CLOSED_MOVED")).toBe(true);
  });

  it("refuses bad requests", async () => {
    await api
      .get("/v1/trips/plan")
      .query({ temples: "a,b,c,d,e,f", from: plus(1) })
      .expect(400);
    await api
      .get("/v1/trips/plan")
      .query({ temples: "kashi-vishwanath-temple-varanasi", from: plus(1), to: plus(20) })
      .expect(400);
    await api
      .get("/v1/trips/plan")
      .query({ temples: "kashi-vishwanath-temple-varanasi", from: "2020-01-01" })
      .expect(400);
    await api
      .get("/v1/trips/plan")
      .query({ temples: "no-such-temple", from: plus(1) })
      .expect(404);
  });

  it("best time to visit: festival days for a real temple, no invented crowd hours", async () => {
    const res = await api
      .get("/v1/catalog/temples/kashi-vishwanath-temple-varanasi/best-time")
      .query({ locale: "hi" })
      .expect(200);
    const b = BestTimeToVisit.parse(res.body);
    expect(b.crowd).toBeNull();
    expect(b.nextDays).toEqual([]);
    expect(b.festivals.length).toBeGreaterThan(0); // Maha Shivaratri and others are linked to Kashi
    expect(b.festivals.every((f) => f.startsOn >= today)).toBe(true);
    expect(b.timings.length).toBeGreaterThan(0);
    expect(b.locale).toBe("hi");
  });

  it("best time to visit: usual waits for a demo temple, labelled simulated", async () => {
    const b = BestTimeToVisit.parse(
      (await api.get("/v1/catalog/temples/demo-shiva-temple-varanasi/best-time").expect(200)).body,
    );
    expect(b.crowd?.dataClass).toBe("SIMULATED");
    expect(b.crowd!.quietest.length).toBeGreaterThan(0);
    expect(b.crowd!.quietest[0]!.p50).toBeLessThanOrEqual(b.crowd!.busiest[0]!.p50);
    expect(b.crowd!.byWeekday.length).toBe(7);
  });

  it("Narad ji plans a trip from a plain question and links to the full plan", async () => {
    const r = NaradReply.parse(
      (
        await api
          .post("/v1/assistant/ask")
          .send({ question: "Plan a trip to Kashi and Ayodhya for 3 days" })
          .expect(200)
      ).body,
    );
    expect(r.intents).toEqual(["TRIP"]);
    expect(r.answer).toMatch(/-day plan for/);
    expect(r.sections.length).toBeGreaterThanOrEqual(1);
    expect(r.sections.flatMap((s) => s.lines).join(" ")).toMatch(/No crowd data/);
    expect(r.actions[0]).toMatchObject({ kind: "trip" });
    expect(r.actions[0]!.href).toMatch(/^\/trip-planner\?temples=/);
  });

  it("Narad ji asks for the temples when none is named, in Hindi", async () => {
    const r = NaradReply.parse(
      (await api.post("/v1/assistant/ask").send({ question: "मेरी यात्रा की योजना बनाओ" }).expect(200)).body,
    );
    expect(r.locale).toBe("hi");
    expect(r.answer).toMatch(/मंदिर/);
    expect(r.actions[0]).toMatchObject({ kind: "trip", href: "/trip-planner" });
  });

  it("Narad ji's best-time answer adds busy festival days and the best-time page", async () => {
    const r = NaradReply.parse(
      (
        await api
          .post("/v1/assistant/ask")
          .send({ question: "best time to visit Kashi Vishwanath" })
          .expect(200)
      ).body,
    );
    expect(r.answer).toMatch(/no crowd data/);
    expect(r.actions.some((a) => a.kind === "best-time" && a.href.endsWith("/best-time-to-visit"))).toBe(
      true,
    );
    expect(r.intents).toContain("TIMINGS");
  });
});
