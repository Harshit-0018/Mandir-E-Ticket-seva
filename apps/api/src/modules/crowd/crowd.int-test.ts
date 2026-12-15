import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import {
  CrowdOutlook,
  CurrentCrowd,
  CrowdPattern,
  OpsDashboard,
  Recommendations,
  TempleStatusNow,
} from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Clock } from "../../common/clock.js";
import {
  type Agent,
  createTempleWithAdmin,
  DATABASE_URL,
  type Harness,
  invitationTokenFor,
  ORIGIN,
  signIn,
  signInPlatformAdmin,
  startHarness,
  uniqueEmail,
  uniqueSlug,
} from "../../test-support/harness.js";
import { addDays, istToday } from "../scheduling/index.js";
import { type CapturePushSender, PUSH_SENDER } from "../notifications/index.js";
import { CrowdWatchService, SimulatorService } from "./index.js";

const key = () => randomUUID();

describe("crowd intelligence & operations", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let clock: Clock;

  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 4, onnotice: () => undefined });
    platform = await signInPlatformAdmin(h);
    clock = h.app.get(Clock);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  /** Published DEMO temple with one gate; `invite` adds a member with a role. */
  async function setupTemple() {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    await sql`update temples set status = 'ACTIVE' where id = ${templeId}`;
    const [{ slug }] = (await sql`select slug from temples where id = ${templeId}`) as unknown as [
      { slug: string },
    ];
    const [gate] =
      await sql`insert into temple_gates (temple_id, key, name, accessible) values (${templeId}, 'north', 'North gate', true) returning id`;
    const invite = async (role: string) => {
      const email = uniqueEmail(role);
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email, role })
        .expect(204);
      await h.dispatcher.runOnce();
      const token = invitationTokenFor(h, email);
      const agent = await signIn(h, email);
      await agent.post("/v1/invitations/accept").set("origin", ORIGIN).send({ token }).expect(200);
      return agent;
    };
    return { templeId, slug, admin, gateId: gate!.id as string, invite };
  }

  /** An active darshan type with half-hourly slots 06:00–12:00 every day. */
  async function setupSchedule(admin: Agent, templeId: string, code = "general") {
    const base = `/v1/temples/${templeId}/darshan-types`;
    const type = await admin
      .post(base)
      .set("origin", ORIGIN)
      .send({
        code,
        nameEn: `Darshan ${code}`,
        durationMinutes: 30,
        maxGroupSize: 6,
        bookingWindowDays: 7,
        cancellationCutoffMinutes: 60,
      })
      .expect(201);
    await admin
      .post(`${base}/${type.body.id}/templates`)
      .set("origin", ORIGIN)
      .send({
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        startTime: "06:00",
        endTime: "12:00",
        slotMinutes: 60,
        capacity: 40,
        validFrom: "2026-01-01",
      })
      .expect(201);
    await admin
      .post(`${base}/${type.body.id}/status`)
      .set("origin", ORIGIN)
      .send({ status: "ACTIVE" })
      .expect(200);
    return type.body.id as string;
  }

  const record = (agent: Agent, templeId: string, body: object) =>
    agent.post(`/v1/temples/${templeId}/crowd/observations`).set("origin", ORIGIN).send(body);

  // ---------------------------------------------------------------- provenance in the database

  describe("provenance constraints (ADR-017)", () => {
    it("refuses simulated sources outside DEMO temples and simulator kinds that are not simulated", async () => {
      const [real] =
        await sql`insert into temples (slug, name, booking_mode, status) values (${uniqueSlug()}, 'Real', 'INFO_ONLY', 'ACTIVE') returning id`;
      await expect(
        sql`insert into data_sources (temple_id, type, name, is_simulated) values (${real!.id}, 'SIMULATOR', 'x', true)`,
      ).rejects.toThrow(/only allowed for DEMO temples/);
      const { templeId } = await setupTemple();
      await expect(
        sql`insert into data_sources (temple_id, type, name, is_simulated) values (${templeId}, 'SIMULATOR', 'x', false)`,
      ).rejects.toThrow(/data_sources_simulated_ck/);
      await expect(
        sql`insert into data_sources (temple_id, type, name, is_simulated) values (${templeId}, 'STAFF_MANUAL', 'x', true)`,
      ).rejects.toThrow(/data_sources_simulated_ck/);
    });

    it("ties every observation's class to its source and keeps observations append-only", async () => {
      const { templeId } = await setupTemple();
      const [sim] =
        await sql`insert into data_sources (temple_id, type, name, is_simulated) values (${templeId}, 'SIMULATOR', 'Sim', true) returning id`;
      const [staff] =
        await sql`insert into data_sources (temple_id, type, name) values (${templeId}, 'STAFF_MANUAL', 'Staff') returning id`;
      const obs = (source: string, cls: string) =>
        sql`insert into crowd_observations (temple_id, source_id, observed_at, metric, value, data_class)
            values (${templeId}, ${source}, now(), 'QUEUE_LENGTH', 10, ${cls}) returning id`;
      await expect(obs(sim!.id, "OBSERVED")).rejects.toThrow(/does not match its source/);
      await expect(obs(staff!.id, "SIMULATED")).rejects.toThrow(/does not match its source/);
      const [ok] = await obs(staff!.id, "OBSERVED");
      await expect(sql`update crowd_observations set value = 99 where id = ${ok!.id}`).rejects.toThrow(
        /append-only/,
      );
      // A source of another temple is refused.
      const other = await setupTemple();
      await expect(
        sql`insert into crowd_observations (temple_id, source_id, observed_at, metric, value, data_class)
            values (${other.templeId}, ${staff!.id}, now(), 'QUEUE_LENGTH', 10, 'OBSERVED')`,
      ).rejects.toThrow(/same temple/);
    });

    it("propagates simulation taint to snapshots and hourly statistics", async () => {
      const { templeId } = await setupTemple();
      const [sim] =
        await sql`insert into data_sources (temple_id, type, name, is_simulated) values (${templeId}, 'SIMULATOR', 'Sim', true) returning id`;
      const [staff] =
        await sql`insert into data_sources (temple_id, type, name) values (${templeId}, 'STAFF_MANUAL', 'Staff') returning id`;
      const snap = (sources: string[], cls: string) =>
        sql`insert into crowd_snapshots (temple_id, as_of, wait_min, wait_max, wait_class, wait_confidence, source_ids, method)
            values (${templeId}, now(), 5, 9, ${cls}, 0.8, ${sources}::uuid[], 'littles-law-v1')`;
      await expect(snap([sim!.id], "ESTIMATED")).rejects.toThrow(/SIMULATED exactly when/);
      await expect(snap([staff!.id, sim!.id], "ESTIMATED")).rejects.toThrow(/SIMULATED exactly when/);
      await expect(snap([staff!.id], "SIMULATED")).rejects.toThrow(/SIMULATED exactly when/);
      await snap([staff!.id, sim!.id], "SIMULATED");
      await snap([staff!.id], "ESTIMATED");
      const stat = (sources: string[], cls: string) =>
        sql`insert into crowd_hourly_stats (temple_id, weekday, hour, p50, p90, n, data_class, source_ids, window_start, window_end)
            values (${templeId}, 1, 8, 10, 20, 5, ${cls}, ${sources}::uuid[], now() - interval '1 day', now())`;
      await expect(stat([sim!.id], "HISTORICAL")).rejects.toThrow(/SIMULATED exactly when/);
      await expect(stat([staff!.id], "SIMULATED")).rejects.toThrow(/SIMULATED exactly when/);
      await stat([sim!.id], "SIMULATED");
    });
  });

  // ---------------------------------------------------------------- staff observations

  it("turns staff observations into provenanced, stale-aware crowd values (staff and public views)", async () => {
    const { templeId, slug, admin, gateId, invite } = await setupTemple();
    const now = new Date();
    vi.spyOn(clock, "now").mockReturnValue(now);

    // No data yet: nothing is invented.
    const none = await admin.get(`/v1/temples/${templeId}/crowd/current`).expect(200);
    expect(CurrentCrowd.parse(none.body).zones).toEqual([]);

    await admin
      .put(`/v1/temples/${templeId}/crowd/settings`)
      .set("origin", ORIGIN)
      .send({
        nominalThroughputPerMinute: 10,
        freshnessMinutes: 30,
        levelThresholds: { moderate: 50, high: 150, veryHigh: 300 },
      })
      .expect(200);

    const gateStaff = await invite("gate_staff");
    await record(gateStaff, templeId, { gateId, metric: "QUEUE_LENGTH", value: 200 }).expect(201);
    await record(gateStaff, templeId, { metric: "DENSITY_LEVEL", value: 2, note: "Main hall" }).expect(201);

    const cur = CurrentCrowd.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/current`).expect(200)).body,
    );
    expect(cur.zones.map((z) => z.name)).toEqual([null, "North gate"]);
    const [whole, north] = cur.zones;
    expect(whole!.level).toMatchObject({ value: "MODERATE", dataClass: "OBSERVED", stale: false });
    expect(whole!.wait).toBeNull();
    // 200 people / 10 per minute = 20 min ± 20 %
    expect(north!.wait).toMatchObject({
      value: { min: 16, max: 24 },
      dataClass: "ESTIMATED",
      confidence: 0.8,
    });
    expect(north!.level).toMatchObject({ value: "HIGH", dataClass: "ESTIMATED" });
    expect(north!.wait!.sourceIds).toHaveLength(1);

    // The public view is the same data, by slug.
    const res = await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/crowd`).expect(200);
    expect(res.headers["cache-control"]).toContain("max-age=15");
    expect(CurrentCrowd.parse(res.body).zones).toHaveLength(2);

    // 40 minutes later the values are stale (freshness 30); after 6 hours they are hidden.
    vi.spyOn(clock, "now").mockReturnValue(new Date(now.getTime() + 40 * 60_000));
    const stale = CurrentCrowd.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/current`).expect(200)).body,
    );
    expect(stale.zones.every((z) => (z.level ?? z.wait)!.stale)).toBe(true);
    vi.spyOn(clock, "now").mockReturnValue(new Date(now.getTime() + 7 * 3_600_000));
    const gone = CurrentCrowd.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/current`).expect(200)).body,
    );
    expect(gone.zones).toEqual([]);
    vi.spyOn(clock, "now").mockReturnValue(new Date(now.getTime() + 1000));

    // A staff-reported wait is shown as observed.
    await record(gateStaff, templeId, { gateId, metric: "WAIT_MINUTES", value: 35 }).expect(201);
    const after = CurrentCrowd.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/current`).expect(200)).body,
    );
    expect(after.zones[1]!.wait).toMatchObject({ value: { min: 35, max: 35 }, dataClass: "OBSERVED" });
    expect(after.zones[1]!.wait!.confidence).toBeUndefined();

    // History lists who recorded what; audit has each observation.
    const list = await admin.get(`/v1/temples/${templeId}/crowd/observations`).expect(200);
    expect(list.body.items).toHaveLength(3);
    expect(list.body.items[0]).toMatchObject({
      metric: "WAIT_MINUTES",
      dataClass: "OBSERVED",
      sourceType: "STAFF_MANUAL",
    });
    const [{ n }] =
      (await sql`select count(*)::int as n from audit_log where temple_id = ${templeId} and action = 'crowd.observation_recorded'`) as unknown as [
        { n: number },
      ];
    expect(n).toBe(3);
  });

  it("notifies once when the crowd turns low, from a fresh report only, and closes the request (ADR-054)", async () => {
    const { templeId, slug, admin } = await setupTemple();
    const watches = h.app.get(CrowdWatchService);
    const push = h.app.get(PUSH_SENDER) as CapturePushSender;
    const now = new Date();
    vi.spyOn(clock, "now").mockReturnValue(now);
    const me = await signIn(h, uniqueEmail("watch"));
    await request(h.app.getHttpServer()).post("/v1/me/crowd-watches").send({ templeSlug: slug }).expect(401);
    const refused = await me
      .post("/v1/me/crowd-watches")
      .set("origin", ORIGIN)
      .send({ templeSlug: slug })
      .expect(409);
    expect(refused.body.code).toBe("PUSH_NOT_ENABLED");
    const token = `ExponentPushToken[${randomUUID().replace(/-/g, "").slice(0, 22)}]`;
    await me
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token, platform: "android" })
      .expect(204);
    await me
      .post("/v1/me/crowd-watches")
      .set("origin", ORIGIN)
      .send({ templeSlug: "no-such-temple" })
      .expect(404);
    const w = await me
      .post("/v1/me/crowd-watches")
      .set("origin", ORIGIN)
      .send({ templeSlug: slug })
      .expect(201);
    const endOfDay = new Date(Date.parse(`${istToday(now)}T00:00:00+05:30`) + 86_400_000).toISOString();
    expect(w.body).toMatchObject({ templeSlug: slug, expiresAt: endOfDay });
    await me.post("/v1/me/crowd-watches").set("origin", ORIGIN).send({ templeSlug: slug }).expect(201);
    expect((await me.get("/v1/me/crowd-watches").expect(200)).body.items).toHaveLength(1);
    const sentToMe = () => push.sent.filter((m) => m.to === token);

    // No reading, then a busy one: nothing is sent. The forecast or usual pattern never counts.
    expect(await watches.sweep()).toBe(0);
    await record(admin, templeId, { metric: "WAIT_MINUTES", value: 90 }).expect(201);
    expect(await watches.sweep()).toBe(0);
    await h.dispatcher.runOnce();
    expect(sentToMe()).toHaveLength(0);

    // A later staff report says it is calm: one push, labelled, opening the crowd screen.
    vi.spyOn(clock, "now").mockReturnValue(new Date(now.getTime() + 60_000));
    await record(admin, templeId, { metric: "WAIT_MINUTES", value: 5 }).expect(201);
    expect(await watches.sweep()).toBe(1);
    await h.dispatcher.runOnce();
    expect(sentToMe()).toHaveLength(1);
    expect(sentToMe()[0]).toMatchObject({
      title: expect.stringMatching(/^\[Demo\] Crowd is low now · Test Temple$/),
      data: { kind: "CROWD_LOW", path: `/crowd/${slug}` },
    });
    expect(sentToMe()[0]!.body).toContain("About 5 min wait; reported by temple staff.");
    expect((await me.get("/v1/me/crowd-watches").expect(200)).body.items).toEqual([]);
    expect(await watches.sweep()).toBe(0);
    await h.dispatcher.runOnce();
    expect(sentToMe()).toHaveLength(1);

    // Cancelling, and requests that run out at the end of the day.
    await me.post("/v1/me/crowd-watches").set("origin", ORIGIN).send({ templeSlug: slug }).expect(201);
    await me.delete(`/v1/me/crowd-watches/${slug}`).set("origin", ORIGIN).expect(204);
    expect((await me.get("/v1/me/crowd-watches").expect(200)).body.items).toEqual([]);
    await me.post("/v1/me/crowd-watches").set("origin", ORIGIN).send({ templeSlug: slug }).expect(201);
    vi.spyOn(clock, "now").mockReturnValue(new Date(Date.parse(endOfDay) + 60_000));
    expect((await me.get("/v1/me/crowd-watches").expect(200)).body.items).toEqual([]);
    expect(await watches.sweep()).toBe(0);
    // The data export lists open requests; account deletion removes them all.
    vi.spyOn(clock, "now").mockReturnValue(new Date(now.getTime() + 120_000));
    await me.post("/v1/me/crowd-watches").set("origin", ORIGIN).send({ templeSlug: slug }).expect(201);
    const exported = await me.get("/v1/me/export").expect(200);
    expect(exported.body.crowdWatches).toEqual([
      expect.objectContaining({ templeSlug: slug, expiresAt: endOfDay }),
    ]);
  });

  it("gives one simple outlook: nothing invented, staff reports labelled, stale after the freshness limit (ADR-051)", async () => {
    const { templeId, slug, admin } = await setupTemple();
    const api = request(h.app.getHttpServer());
    const now = new Date();
    vi.spyOn(clock, "now").mockReturnValue(now);
    const empty = CrowdOutlook.parse(
      (await api.get(`/v1/catalog/temples/${slug}/crowd/outlook`).expect(200)).body,
    );
    expect(empty.now).toMatchObject({
      level: "UNKNOWN",
      source: "UNAVAILABLE",
      wait: null,
      freshness: "NONE",
    });
    expect(empty.advice).toBe("UNKNOWN");
    expect(empty.days).toHaveLength(7);
    expect(empty.days.every((d) => d.level === "UNKNOWN")).toBe(true);
    expect(empty.bestWindow).toBeNull();

    await admin
      .put(`/v1/temples/${templeId}/crowd/settings`)
      .set("origin", ORIGIN)
      .send({ nominalThroughputPerMinute: 10, freshnessMinutes: 30, levelThresholds: null })
      .expect(200);
    await record(admin, templeId, { metric: "DENSITY_LEVEL", value: 3 }).expect(201);
    await record(admin, templeId, { metric: "WAIT_MINUTES", value: 40 }).expect(201);
    const fresh = CrowdOutlook.parse(
      (await api.get(`/v1/catalog/temples/${slug}/crowd/outlook`).expect(200)).body,
    );
    expect(fresh.now).toMatchObject({
      level: "HIGH",
      source: "STAFF_REPORTED",
      freshness: "FRESH",
      zone: null,
    });
    expect(fresh.now.wait).not.toBeNull();
    // This hour's bar is the report itself, marked as actual.
    expect(fresh.today.find((h) => h.hour === fresh.hourNow)).toMatchObject({
      kind: "ACTUAL",
      level: "HIGH",
    });

    // Staff see exactly what devotees see, in the console (crowd.read) and only for their own temple.
    const staff = CrowdOutlook.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/outlook`).expect(200)).body,
    );
    expect(staff.now).toEqual(fresh.now);
    const other = await setupTemple();
    await other.admin.get(`/v1/temples/${templeId}/crowd/outlook`).expect(403);
    // A long reported wait outranks a calmer level.
    vi.spyOn(clock, "now").mockReturnValue(new Date(now.getTime() + 60_000));
    await record(admin, templeId, { metric: "WAIT_MINUTES", value: 400 }).expect(201);
    const long = CrowdOutlook.parse(
      (await api.get(`/v1/catalog/temples/${slug}/crowd/outlook`).expect(200)).body,
    );
    expect(long.now.level).toBe("VERY_HIGH");

    vi.spyOn(clock, "now").mockReturnValue(new Date(now.getTime() + 45 * 60_000));
    const old = CrowdOutlook.parse(
      (await api.get(`/v1/catalog/temples/${slug}/crowd/outlook`).expect(200)).body,
    );
    expect(old.now).toMatchObject({ level: "VERY_HIGH", freshness: "STALE" });
    expect(old.now.ageMinutes).toBeGreaterThanOrEqual(44);
    await api.get(`/v1/catalog/temples/no-such-temple/crowd/outlook`).expect(404);
  });

  it("validates observations and enforces roles", async () => {
    const { templeId, admin, invite } = await setupTemple();
    await record(admin, templeId, { metric: "DENSITY_LEVEL", value: 7 }).expect(400);
    await record(admin, templeId, { metric: "QUEUE_LENGTH", value: -1 }).expect(400);
    await record(admin, templeId, {
      metric: "QUEUE_LENGTH",
      value: 5,
      observedAt: new Date(Date.now() + 3_600_000).toISOString(),
    }).expect(400);
    await record(admin, templeId, { metric: "QUEUE_LENGTH", value: 5, gateId: randomUUID() }).expect(404);
    const viewer = await invite("viewer");
    await record(viewer, templeId, { metric: "QUEUE_LENGTH", value: 5 }).expect(403);
    await viewer.get(`/v1/temples/${templeId}/crowd/current`).expect(200);
    await viewer.get(`/v1/temples/${templeId}/dashboard`).expect(200);
    const editor = await invite("content_editor");
    await editor.get(`/v1/temples/${templeId}/crowd/current`).expect(403);
    await editor.get(`/v1/temples/${templeId}/crowd/outlook`).expect(403);
    await viewer.get(`/v1/temples/${templeId}/crowd/outlook`).expect(200);
    const ops = await invite("ops_officer");
    await ops
      .put(`/v1/temples/${templeId}/crowd/settings`)
      .set("origin", ORIGIN)
      .send({ nominalThroughputPerMinute: 10, freshnessMinutes: 30, levelThresholds: null })
      .expect(403);
    await admin
      .put(`/v1/temples/${templeId}/crowd/settings`)
      .set("origin", ORIGIN)
      .send({
        nominalThroughputPerMinute: 10,
        freshnessMinutes: 30,
        levelThresholds: { moderate: 5, high: 4, veryHigh: 9 },
      })
      .expect(400);
  });

  // ---------------------------------------------------------------- simulator, patterns, recommendations

  it("simulates demo history end to end as SIMULATED, builds the pattern and recommends quieter slots", async () => {
    const { templeId, slug, admin } = await setupTemple();
    const typeId = await setupSchedule(admin, templeId);

    // Before any history, recommendations fall back to booking load and carry no crowd data class.
    const tomorrow = addDays(istToday(new Date()), 1);
    const api = request(h.app.getHttpServer());
    const before = Recommendations.parse(
      (
        await api
          .get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/recommendations?date=${tomorrow}`)
          .expect(200)
      ).body,
    );
    expect(before.basis).toBe("BOOKING_LOAD");
    expect(before.basisDataClass).toBeNull();
    expect(before.items).toHaveLength(3);

    const sim = await admin
      .post(`/v1/temples/${templeId}/crowd/simulate`)
      .set("origin", ORIGIN)
      .send({ days: 21 })
      .expect(201);
    expect(sim.body.observations).toBeGreaterThan(400);
    expect(sim.body.snapshots).toBe(sim.body.observations);
    // Idempotent: a second run adds nothing for the same period.
    const again = await admin
      .post(`/v1/temples/${templeId}/crowd/simulate`)
      .set("origin", ORIGIN)
      .send({ days: 21 })
      .expect(201);
    expect(again.body.observations).toBeLessThanOrEqual(1);

    const classes =
      await sql`select distinct data_class from crowd_observations where temple_id = ${templeId}`;
    expect(classes.map((r) => r.data_class)).toEqual(["SIMULATED"]);
    const snapClasses =
      await sql`select distinct wait_class from crowd_snapshots where temple_id = ${templeId}`;
    expect(snapClasses.map((r) => r.wait_class)).toEqual(["SIMULATED"]);

    const pattern = CrowdPattern.parse(
      (await api.get(`/v1/catalog/temples/${slug}/crowd/pattern`).expect(200)).body,
    );
    // The outlook built from it is simulated from end to end, and says so.
    const outlook = CrowdOutlook.parse(
      (await api.get(`/v1/catalog/temples/${slug}/crowd/outlook`).expect(200)).body,
    );
    expect(outlook.demo).toBe(true);
    expect(outlook.basis).toMatchObject({ kind: "PATTERN", dataClass: "SIMULATED" });
    expect(["SIMULATED", "UNAVAILABLE"]).toContain(outlook.now.source);
    expect(outlook.today.filter((x) => x.dataClass).every((x) => x.dataClass === "SIMULATED")).toBe(true);
    expect(outlook.days.filter((d) => d.level !== "UNKNOWN").length).toBeGreaterThan(0);
    expect(pattern.pattern).toMatchObject({
      dataClass: "SIMULATED",
      method: "hourly-p50-p90-v1",
      stale: false,
    });
    expect(pattern.pattern!.value.cells.length).toBeGreaterThan(50);
    expect(pattern.pattern!.value.cells.every((c) => c.n >= 3 && c.p90 >= c.p50)).toBe(true);

    const rec = Recommendations.parse(
      (
        await api
          .get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/recommendations?date=${tomorrow}`)
          .expect(200)
      ).body,
    );
    expect(rec).toMatchObject({
      basis: "HISTORICAL_PATTERN",
      basisDataClass: "SIMULATED",
      method: "rec-rules-v2",
    });
    expect(rec.items).toHaveLength(3);
    expect(rec.items[0]!.score).toBeGreaterThanOrEqual(rec.items[2]!.score);
    expect(rec.items[0]!.reasons.join(" ")).toMatch(/wait about \d+ minutes/);

    // Real temples cannot be simulated.
    const real = await createTempleWithAdmin(h, platform, "INFO_ONLY");
    await real.admin
      .post(`/v1/temples/${real.templeId}/crowd/simulate`)
      .set("origin", ORIGIN)
      .send({ days: 1 })
      .expect(422);
  });

  it("writes one live demo tick per period even when workers race", async () => {
    const { templeId, admin } = await setupTemple();
    await admin
      .post(`/v1/temples/${templeId}/crowd/simulate`)
      .set("origin", ORIGIN)
      .send({ days: 1 })
      .expect(201);
    // 08:05 IST on a fixed day: the simulated temple is open.
    const at = new Date("2026-12-07T02:35:00Z");
    vi.spyOn(clock, "now").mockReturnValue(at);
    const sim = h.app.get(SimulatorService);
    await Promise.all([sim.tick(), sim.tick(), sim.tick()]);
    const rows =
      await sql`select count(*)::int as n from crowd_observations where temple_id = ${templeId} and observed_at = '2026-12-07T02:30:00Z'`;
    expect(rows[0]!.n).toBe(1);
  });

  // ---------------------------------------------------------------- pauses & announcements

  it("pauses and resumes bookings, and shows the reason to devotees", async () => {
    const { templeId, slug, admin, invite } = await setupTemple();
    const typeId = await setupSchedule(admin, templeId, "general");
    const otherId = await setupSchedule(admin, templeId, "special");
    const tomorrow = addDays(istToday(new Date()), 1);
    const [slot] =
      await sql`select id from slots where darshan_type_id = ${typeId} and local_date = ${tomorrow} order by starts_at limit 1`;
    const [otherSlot] =
      await sql`select id from slots where darshan_type_id = ${otherId} and local_date = ${tomorrow} order by starts_at limit 1`;
    const devotee = await signIn(h, uniqueEmail("pilgrim"));
    const hold = (slotId: string) =>
      devotee.post("/v1/holds").set("origin", ORIGIN).set("idempotency-key", key()).send({ slotId, pax: 1 });

    const viewer = await invite("viewer");
    await viewer
      .post(`/v1/temples/${templeId}/pauses`)
      .set("origin", ORIGIN)
      .send({ reason: "Festival rush" })
      .expect(403);
    const ops = await invite("ops_officer");
    const pause = await ops
      .post(`/v1/temples/${templeId}/pauses`)
      .set("origin", ORIGIN)
      .send({ darshanTypeId: typeId, reason: "Queue is full for today." })
      .expect(201);

    const refused = await hold(slot!.id).expect(409);
    expect(refused.body).toMatchObject({ code: "TEMPLE_PAUSED", title: "Bookings are paused" });
    expect(refused.body.detail).toContain("Queue is full for today.");
    await hold(otherSlot!.id).expect(201); // other darshan types are not affected

    const api = request(h.app.getHttpServer());
    const day = await api
      .get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/availability?date=${tomorrow}`)
      .expect(200);
    expect(day.body.pause).toEqual({ reason: "Queue is full for today.", until: null });
    const status = TempleStatusNow.parse(
      (await api.get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    expect(status.pause).toBeNull();
    expect(status.typePauses[typeId]).toEqual({ reason: "Queue is full for today.", until: null });

    // A temple-wide pause blocks confirmation of an existing hold too.
    const wide = await ops
      .post(`/v1/temples/${templeId}/pauses`)
      .set("origin", ORIGIN)
      .send({ reason: "Gates closed briefly." })
      .expect(201);
    const held =
      await sql`select id from booking_holds where slot_id = ${otherSlot!.id} and status = 'ACTIVE'`;
    const confirm = await devotee
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", key())
      .send({ holdId: held[0]!.id, attendees: [{ displayName: "Pilgrim", ageBand: "ADULT" }] })
      .expect(409);
    expect(confirm.body.code).toBe("TEMPLE_PAUSED");

    await ops.delete(`/v1/temples/${templeId}/pauses/${wide.body.id}`).set("origin", ORIGIN).expect(200);
    await ops.delete(`/v1/temples/${templeId}/pauses/${pause.body.id}`).set("origin", ORIGIN).expect(200);
    await ops.delete(`/v1/temples/${templeId}/pauses/${pause.body.id}`).set("origin", ORIGIN).expect(404);
    await hold(slot!.id).expect(201);
    const list = await ops.get(`/v1/temples/${templeId}/pauses`).expect(200);
    expect(list.body.items.every((p: { liftedAt: string | null }) => p.liftedAt !== null)).toBe(true);
    const audits =
      await sql`select action from audit_log where temple_id = ${templeId} and action like 'operations.%' order by at`;
    expect(audits.map((a) => a.action)).toEqual([
      "operations.bookings_paused",
      "operations.bookings_paused",
      "operations.bookings_resumed",
      "operations.bookings_resumed",
    ]);
  });

  it("publishes, edits and withdraws announcements; drafts and ended ones stay private", async () => {
    const { templeId, slug, admin, invite } = await setupTemple();
    const api = request(h.app.getHttpServer());
    const ops = await invite("ops_officer");
    await ops
      .post(`/v1/temples/${templeId}/announcements`)
      .set("origin", ORIGIN)
      .send({ title: "Hello", body: "World" })
      .expect(403);
    const manager = await invite("temple_manager");
    const draft = await manager
      .post(`/v1/temples/${templeId}/announcements`)
      .set("origin", ORIGIN)
      .send({ title: "Evening aarti moved", body: "Aarti is at 7:30 PM today.", severity: "ADVISORY" })
      .expect(201);
    expect(draft.body.status).toBe("DRAFT");
    let status = TempleStatusNow.parse(
      (await api.get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    expect(status.announcements).toEqual([]);

    await manager
      .put(`/v1/temples/${templeId}/announcements/${draft.body.id}`)
      .set("origin", ORIGIN)
      .send({
        title: "Evening aarti moved",
        body: "Aarti is at 7:45 PM today.",
        severity: "ADVISORY",
        publish: true,
      })
      .expect(200);
    const urgent = await admin
      .post(`/v1/temples/${templeId}/announcements`)
      .set("origin", ORIGIN)
      .send({ title: "North gate closed", body: "Use the south gate.", severity: "URGENT", publish: true })
      .expect(201);
    status = TempleStatusNow.parse((await api.get(`/v1/catalog/temples/${slug}/status`).expect(200)).body);
    expect(status.announcements.map((a) => a.title)).toEqual(["North gate closed", "Evening aarti moved"]);
    expect(status.announcements[1]!.body).toBe("Aarti is at 7:45 PM today.");

    await admin
      .delete(`/v1/temples/${templeId}/announcements/${urgent.body.id}`)
      .set("origin", ORIGIN)
      .expect(200);
    status = TempleStatusNow.parse((await api.get(`/v1/catalog/temples/${slug}/status`).expect(200)).body);
    expect(status.announcements.map((a) => a.title)).toEqual(["Evening aarti moved"]);
    await admin
      .put(`/v1/temples/${templeId}/announcements/${urgent.body.id}`)
      .set("origin", ORIGIN)
      .send({ title: "Again", body: "Again and again", publish: true })
      .expect(409);
    await admin
      .post(`/v1/temples/${templeId}/announcements`)
      .set("origin", ORIGIN)
      .send({ title: "Past", body: "Already over", endsAt: new Date(Date.now() - 60_000).toISOString() })
      .expect(400);

    const dash = OpsDashboard.parse((await ops.get(`/v1/temples/${templeId}/dashboard`).expect(200)).body);
    expect(dash.announcements.map((a) => a.title)).toEqual(["Evening aarti moved"]);
    expect(dash.bookings).toEqual({ confirmed: 0, people: 0, admitted: 0, noShow: 0, cancelled: 0 });
  });

  // ---------------------------------------------------------------- live stream

  it("streams full state on connect, pushes changes, and is complete again after a reconnect", async () => {
    const { templeId, slug, admin } = await setupTemple();
    const server = h.app.getHttpServer();
    if (!server.listening) await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const url = `http://127.0.0.1:${port}/v1/catalog/temples/${slug}/live`;

    const missing = await fetch(`http://127.0.0.1:${port}/v1/catalog/temples/no-such-temple/live`);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-type")).toContain("problem+json");

    /** Reads events until `count` have arrived. */
    async function connect() {
      const ac = new AbortController();
      const res = await fetch(url, { signal: ac.signal });
      expect(res.headers.get("content-type")).toContain("text/event-stream");
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      const events: { event: string; data: unknown }[] = [];
      const next = async (count: number) => {
        const deadline = Date.now() + 5000;
        while (events.length < count) {
          if (Date.now() > deadline) throw new Error(`Timed out with ${events.length} events`);
          const { value, done } = await reader.read();
          if (done) throw new Error("Stream ended");
          buf += decoder.decode(value, { stream: true });
          let i: number;
          while ((i = buf.indexOf("\n\n")) >= 0) {
            const block = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const ev = /^event: (.+)$/m.exec(block)?.[1];
            const data = /^data: (.+)$/m.exec(block)?.[1];
            if (ev && data) events.push({ event: ev, data: JSON.parse(data) });
          }
        }
        return events;
      };
      return { next, close: () => ac.abort() };
    }

    const first = await connect();
    const initial = await first.next(2);
    expect(initial.map((e) => e.event).sort()).toEqual(["crowd", "status"]);
    expect(CurrentCrowd.parse(initial.find((e) => e.event === "crowd")!.data).zones).toEqual([]);

    await record(admin, templeId, { metric: "WAIT_MINUTES", value: 25 }).expect(201);
    const pushed = await first.next(3);
    const crowd = CurrentCrowd.parse(pushed[2]!.data);
    expect(pushed[2]!.event).toBe("crowd");
    expect(crowd.zones[0]!.wait).toMatchObject({ value: { min: 25, max: 25 }, dataClass: "OBSERVED" });

    await admin
      .post(`/v1/temples/${templeId}/announcements`)
      .set("origin", ORIGIN)
      .send({ title: "Darshan delayed", body: "Thirty minutes late today.", publish: true })
      .expect(201);
    const withStatus = await first.next(4);
    expect(withStatus[3]!.event).toBe("status");
    expect(TempleStatusNow.parse(withStatus[3]!.data).announcements[0]!.title).toBe("Darshan delayed");
    first.close();

    // Reconnect: the first events are the complete current state, including what happened while away.
    await record(admin, templeId, { metric: "WAIT_MINUTES", value: 40 }).expect(201);
    const second = await connect();
    const again = await second.next(2);
    const state = CurrentCrowd.parse(again.find((e) => e.event === "crowd")!.data);
    expect(state.zones[0]!.wait!.value).toEqual({ min: 40, max: 40 });
    expect(TempleStatusNow.parse(again.find((e) => e.event === "status")!.data).announcements).toHaveLength(
      1,
    );
    second.close();
  });
});
