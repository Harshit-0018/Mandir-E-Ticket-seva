import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CounterKeyList,
  CreatedCounterKey,
  CrowdAlert,
  CrowdAlertList,
  CrowdForecast,
  CurrentCrowd,
  ModelRunList,
  OpsDashboard,
  Recommendations,
  SystemStatus,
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
  ORIGIN,
  signIn,
  signInPlatformAdmin,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";
import { type CapturePushSender, PUSH_SENDER } from "../notifications/index.js";
import { addDays, istToday } from "../scheduling/index.js";
import { AlertService, SimulatorService } from "./index.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const INTELLIGENCE = resolve(HERE, "../../../../../services/intelligence");
const hasUv = spawnSync("uv", ["--version"]).status === 0;
/** CI sets this so a missing forecaster fails instead of skipping. */
const requireForecaster = process.env.REQUIRE_FORECASTER === "1";

/** 06:30 IST tomorrow: slots from 07:00 are still ahead. */
const T0 = new Date(Date.parse(`${addDays(istToday(new Date()), 1)}T01:00:00Z`));
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

describe("crowd intelligence v2 (R3): forecasts, vigilance alerts, counter devices", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let clock: Clock;
  let alerts: AlertService;
  let push: CapturePushSender;

  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 4, onnotice: () => undefined });
    platform = await signInPlatformAdmin(h);
    clock = h.app.get(Clock);
    alerts = h.app.get(AlertService);
    push = h.app.get(PUSH_SENDER) as CapturePushSender;
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  const setNow = (d: Date) => vi.spyOn(clock, "now").mockReturnValue(d);

  /** Published DEMO temple with a gate and an active darshan type (hourly 06:00–12:00, 40 places). */
  async function setupTemple() {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    await sql`update temples set status = 'ACTIVE' where id = ${templeId}`;
    const [{ slug }] = (await sql`select slug from temples where id = ${templeId}`) as unknown as [
      { slug: string },
    ];
    const [gate] =
      await sql`insert into temple_gates (temple_id, key, name, accessible) values (${templeId}, 'north', 'North gate', true) returning id`;
    const base = `/v1/temples/${templeId}/darshan-types`;
    const type = await admin
      .post(base)
      .set("origin", ORIGIN)
      .send({
        code: "general",
        nameEn: "General Darshan",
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
    return { templeId, slug, admin, gateId: gate!.id as string, typeId: type.body.id as string };
  }

  async function bookFirstSlotOn(agent: Agent, typeId: string, date: string) {
    const [slot] =
      await sql`select id from slots where darshan_type_id = ${typeId} and local_date = ${date} order by starts_at limit 1`;
    const hold = await agent
      .post("/v1/holds")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ slotId: (slot as { id: string }).id, pax: 1 })
      .expect(201);
    await agent
      .post("/v1/bookings")
      .set("origin", ORIGIN)
      .set("idempotency-key", randomUUID())
      .send({ holdId: hold.body.id, attendees: [{ displayName: "Devotee", ageBand: "ADULT" }] })
      .expect(201);
  }

  const pushToken = () => `ExponentPushToken[${randomUUID().replace(/-/g, "").slice(0, 22)}]`;

  // ---------------------------------------------------------------- database guards

  describe("provenance guards", () => {
    it("keeps forecasts SIMULATED exactly when an input was simulated", async () => {
      setNow(T0);
      const { templeId } = await setupTemple();
      const [staff] =
        await sql`insert into data_sources (temple_id, type, name) values (${templeId}, 'STAFF_MANUAL', 'Staff') returning id`;
      const [sim] =
        await sql`insert into data_sources (temple_id, type, name, is_simulated) values (${templeId}, 'SIMULATOR', 'Sim', true) returning id`;
      const row = (cls: string, src: string) =>
        sql`insert into crowd_forecasts (temple_id, local_date, hour, p50, lo, hi, data_class, source_ids, model_version, run_id)
            values (${templeId}, '2030-01-01', ${Math.floor(Math.random() * 24)}, 10, 5, 15, ${cls}, ${[src]}, 'v', ${randomUUID()})`;
      await expect(row("FORECAST", sim!.id)).rejects.toThrow(/SIMULATED exactly when/);
      await expect(row("SIMULATED", staff!.id)).rejects.toThrow(/SIMULATED exactly when/);
      await expect(
        sql`insert into crowd_forecasts (temple_id, local_date, hour, p50, lo, hi, data_class, source_ids, model_version, run_id)
            values (${templeId}, '2030-01-01', 3, 10, 12, 15, 'FORECAST', ${[staff!.id]}, 'v', ${randomUUID()})`,
      ).rejects.toThrow(/crowd_forecasts_range_ck/);
    });

    it("lets a temple with simulated data carry only SIMULATED live alerts, and no other temple any", async () => {
      setNow(T0);
      const { templeId: real } = await setupTemple();
      const { templeId: demo } = await setupTemple();
      await sql`insert into data_sources (temple_id, type, name, is_simulated) values (${demo}, 'SIMULATOR', 'Sim', true)`;
      const alert = (temple: string, cls: string) =>
        sql`insert into crowd_alerts (temple_id, kind, vigilance, data_class, starts_at) values (${temple}, 'CROWD_RISING', 'ORANGE', ${cls}, now())`;
      await expect(alert(real, "SIMULATED")).rejects.toThrow(/must be SIMULATED, and only those/);
      await expect(alert(demo, "OBSERVED")).rejects.toThrow(/must be SIMULATED, and only those/);
      await alert(real, "OBSERVED");
      // One open alert of a kind per zone.
      await expect(alert(real, "OBSERVED")).rejects.toThrow(/crowd_alerts_open_uq/);
    });
  });

  // ---------------------------------------------------------------- live alerts

  it("raises, escalates, eases and expires a crowd alert, telling booked devotees once", async () => {
    setNow(T0);
    const { templeId, slug, admin, typeId } = await setupTemple();
    const devotee = await signIn(h, uniqueEmail("dev"));
    const token = pushToken();
    await devotee
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token, platform: "android", locale: "en" })
      .expect(204);
    await bookFirstSlotOn(devotee, typeId, istToday(T0));
    const report = (minutes: number) =>
      admin
        .post(`/v1/temples/${templeId}/crowd/observations`)
        .set("origin", ORIGIN)
        .send({ metric: "WAIT_MINUTES", value: minutes })
        .expect(201);

    // Yellow (60 min against 45/90/150) raises nothing.
    await report(60);
    await alerts.evaluateLive(templeId);
    let status = TempleStatusNow.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    expect(status.alerts.filter((a) => a.kind === "CROWD_RISING")).toEqual([]);
    const crowd = CurrentCrowd.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/crowd`).expect(200)).body,
    );
    expect(crowd.zones[0]!.vigilance).toBe("YELLOW");

    // Orange: raised, labelled OBSERVED (staff report), pushed to the booked devotee.
    setNow(at(5));
    await report(120);
    expect(await alerts.evaluateLive(templeId)).toBe(true);
    status = TempleStatusNow.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    const rising = status.alerts.find((a) => a.kind === "CROWD_RISING")!;
    expect(rising).toMatchObject({ vigilance: "ORANGE", dataClass: "OBSERVED", gate: null });
    expect(rising.params).toMatchObject({ waitMin: 120, waitMax: 120 });
    await h.dispatcher.runOnce();
    const mine = () => push.sent.filter((m) => m.to === token && m.data.kind === "CROWD_ALERT");
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toMatchObject({ data: { kind: "CROWD_ALERT", path: `/temples/${slug}` } });
    expect(mine()[0]!.title).toContain("Orange: very busy");
    expect(mine()[0]!.title).toMatch(/^\[Demo\] /);

    // Evaluating again changes nothing and sends nothing.
    expect(await alerts.evaluateLive(templeId)).toBe(false);

    // Red: the same alert escalates in place and pushes once more.
    setNow(at(10));
    await report(200);
    await alerts.evaluateLive(templeId);
    status = TempleStatusNow.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    const red = status.alerts.find((a) => a.kind === "CROWD_RISING")!;
    expect(red.id).toBe(rising.id);
    expect(red.vigilance).toBe("RED");
    await h.dispatcher.runOnce();
    expect(mine()).toHaveLength(2);

    // Staff acknowledge it (idempotent), seen on the dashboard.
    const ack = CrowdAlert.parse(
      (
        await admin
          .post(`/v1/temples/${templeId}/crowd/alerts/${red.id}/acknowledge`)
          .set("origin", ORIGIN)
          .expect(200)
      ).body,
    );
    expect(ack.acknowledgedAt).not.toBeNull();
    expect(ack.acknowledgedBy).toContain("@");
    await admin
      .post(`/v1/temples/${templeId}/crowd/alerts/${red.id}/acknowledge`)
      .set("origin", ORIGIN)
      .expect(200);
    const dash = OpsDashboard.parse((await admin.get(`/v1/temples/${templeId}/dashboard`).expect(200)).body);
    expect(dash.alerts.map((a) => a.id)).toContain(red.id);

    // Back to Green: resolved, and an easing notice for an hour.
    setNow(at(15));
    await report(20);
    await alerts.evaluateLive(templeId);
    status = TempleStatusNow.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    expect(status.alerts.find((a) => a.kind === "CROWD_RISING")).toBeUndefined();
    const easing = status.alerts.find((a) => a.kind === "CROWD_EASING")!;
    expect(easing.vigilance).toBe("GREEN");
    expect(Date.parse(easing.endsAt!) - at(15).getTime()).toBe(60 * 60_000);
    await h.dispatcher.runOnce();
    expect(mine()).toHaveLength(2); // easing is never pushed

    // Rising again within two hours: shown, but not pushed again.
    setNow(at(20));
    await report(100);
    await alerts.evaluateLive(templeId);
    await h.dispatcher.runOnce();
    expect(mine()).toHaveLength(2);

    // The reports go stale: the alert ends without an easing notice (we never guess).
    setNow(at(20 + 31));
    await alerts.evaluateLive(templeId);
    const recent = CrowdAlertList.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/alerts?state=recent`).expect(200)).body,
    );
    expect(recent.items.filter((a) => a.kind === "CROWD_RISING").every((a) => a.resolvedAt)).toBe(true);
    const active = CrowdAlertList.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/alerts`).expect(200)).body,
    );
    expect(active.items.filter((a) => a.kind === "CROWD_RISING")).toEqual([]);

    const audit =
      (await sql`select action from audit_log where temple_id = ${templeId} and entity = 'crowd_alert'`) as unknown as {
        action: string;
      }[];
    expect(new Set(audit.map((a) => a.action))).toEqual(
      new Set([
        "crowd.alert_raised",
        "crowd.alert_changed",
        "crowd.alert_resolved",
        "crowd.alert_acknowledged",
      ]),
    );
  });

  it("labels the alerts of a temple with simulated data SIMULATED", async () => {
    setNow(T0);
    const { templeId, slug, admin } = await setupTemple();
    await sql`insert into data_sources (temple_id, type, name, is_simulated) values (${templeId}, 'SIMULATOR', 'Demo simulator', true)`;
    await admin
      .post(`/v1/temples/${templeId}/crowd/observations`)
      .set("origin", ORIGIN)
      .send({ metric: "WAIT_MINUTES", value: 160 })
      .expect(201);
    await alerts.evaluateLive(templeId);
    const status = TempleStatusNow.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    expect(status.alerts[0]).toMatchObject({
      kind: "CROWD_RISING",
      vigilance: "RED",
      dataClass: "SIMULATED",
    });
  });

  // ---------------------------------------------------------------- planned alerts

  it("warns of the temple's own festival (Red) and of forecast peaks, once each, and withdraws them", async () => {
    setNow(T0);
    const { templeId, slug, typeId } = await setupTemple();
    const today = istToday(T0);
    const festDay = addDays(today, 3);
    const key = `test-fest-${randomUUID().slice(0, 6)}`;
    await sql`insert into festivals (slug, key, name_en, name_hi, name_ta, starts_on, ends_on, kind, description_en, description_hi, busy, date_basis, source_title, source_url, verified_at)
      values (${`${key}-x`}, ${key}, 'Test Utsav', 'टेस्ट उत्सव', 'சோதனை விழா', ${festDay}, ${festDay}, 'TEMPLE', 'd', 'd', true, 'ANNOUNCED', 'Temple', 'https://example.org', '2026-11-01')`;
    await sql`insert into festival_temples (festival_key, temple_slug, note_en, note_hi) values (${key}, ${slug}, 'n', 'n')`;

    // Forecast: very long waits at 09:00 and 10:00 tomorrow.
    const [staff] =
      await sql`insert into data_sources (temple_id, type, name) values (${templeId}, 'STAFF_MANUAL', 'Staff observations') returning id`;
    const runId = randomUUID();
    await sql`insert into crowd_model_runs (id, temple_id, model_version, status, started_at, finished_at, training_weeks, training_points, mae_minutes, interval_coverage, data_class)
      values (${runId}, ${templeId}, 'seasonal-festival-v1', 'OK', ${T0}, ${T0}, 6, 400, 8.5, 0.78, 'FORECAST')`;
    const tomorrow = addDays(today, 1);
    for (const [hour, p50] of [
      [7, 20],
      [8, 60],
      [9, 170],
      [10, 120],
      [11, 30],
    ] as const) {
      await sql`insert into crowd_forecasts (temple_id, local_date, hour, p50, lo, hi, data_class, source_ids, model_version, run_id)
        values (${templeId}, ${tomorrow}, ${hour}, ${p50}, ${p50 * 0.8}, ${p50 * 1.2}, 'FORECAST', ${[staff!.id]}, 'seasonal-festival-v1', ${runId})`;
    }

    const devotee = await signIn(h, uniqueEmail("fest"));
    const token = pushToken();
    await devotee
      .post("/v1/me/push-devices")
      .set("origin", ORIGIN)
      .send({ token, platform: "ios", locale: "hi" })
      .expect(204);
    await bookFirstSlotOn(devotee, typeId, tomorrow);

    expect(await alerts.evaluatePlanned(templeId)).toBe(true);
    expect(await alerts.evaluatePlanned(templeId)).toBe(false);
    const status = TempleStatusNow.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    const fest = status.alerts.find((a) => a.kind === "FESTIVAL_PEAK" && a.params.festival?.key === key)!;
    expect(fest).toMatchObject({ vigilance: "RED", dataClass: "FORECAST" });
    expect(fest.params).toMatchObject({
      date: festDay,
      festival: { templeFestival: true, names: { hi: "टेस्ट उत्सव" } },
    });
    const peak = status.alerts.find((a) => a.kind === "FORECAST_PEAK" && a.params.date === tomorrow)!;
    expect(peak).toMatchObject({ vigilance: "RED", dataClass: "FORECAST" });
    expect(peak.params).toMatchObject({ fromHour: 9, toHour: 10, waitMax: 170 });
    // Most serious first.
    expect(status.alerts[0]!.vigilance).toBe("RED");

    // The devotee booked tomorrow hears about tomorrow's forecast peak, in Hindi; nobody is booked on the festival.
    await h.dispatcher.runOnce();
    const sent = push.sent.filter((m) => m.to === token && m.data.kind === "CROWD_ALERT");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.title).toContain("लाल: अत्यधिक भीड़");

    // The public forecast: labelled FORECAST, festival day marked, accuracy shown.
    const fc = CrowdForecast.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/crowd/forecast`).expect(200))
        .body,
    );
    expect(fc.forecast).toMatchObject({
      dataClass: "FORECAST",
      stale: false,
      method: "seasonal-festival-v1",
    });
    expect(fc.forecast!.confidence).toBeGreaterThan(0);
    expect(fc.model).toMatchObject({ maeMinutes: 8.5, intervalCoverage: 0.78, trainingWeeks: 6 });
    expect(fc.forecast!.value.cells.find((c) => c.hour === 9)).toMatchObject({ vigilance: "RED", p50: 170 });

    // Recommendations v2 use the forecast.
    const rec = Recommendations.parse(
      (
        await request(h.app.getHttpServer())
          .get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/recommendations?date=${tomorrow}`)
          .expect(200)
      ).body,
    );
    expect(rec).toMatchObject({ method: "rec-rules-v2", basis: "FORECAST", basisDataClass: "FORECAST" });
    expect(rec.items[0]!.localStart).toBe("07:00");
    expect(rec.items[0]!.reasonCodes).toContainEqual({ code: "EXPECTED_WAIT", minutes: 20 });
    const festRec = Recommendations.parse(
      (
        await request(h.app.getHttpServer())
          .get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/recommendations?date=${festDay}`)
          .expect(200)
      ).body,
    );
    expect(festRec.festival).toMatchObject({ key, templeFestival: true });

    // The forecast is replaced without the peak: the warning is withdrawn.
    await sql`delete from crowd_forecasts where temple_id = ${templeId}`;
    await alerts.evaluatePlanned(templeId);
    const after = TempleStatusNow.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    expect(after.alerts.find((a) => a.kind === "FORECAST_PEAK")).toBeUndefined();
    expect(
      after.alerts.find((a) => a.kind === "FESTIVAL_PEAK" && a.params.festival?.key === key),
    ).toBeDefined();

    // After the festival day it is resolved.
    setNow(new Date(Date.parse(`${addDays(festDay, 1)}T00:30:00+05:30`)));
    await alerts.evaluatePlanned(templeId);
    const later = TempleStatusNow.parse(
      (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/status`).expect(200)).body,
    );
    expect(later.alerts.find((a) => a.params.festival?.key === key)).toBeUndefined();

    // The festival calendar is shared reference data: leave it as it was.
    await sql`delete from festival_temples where festival_key = ${key}`;
    await sql`delete from festivals where key = ${key}`;
  });

  // ---------------------------------------------------------------- counter devices

  it("accepts readings only from valid device keys, pinned to their gate, and stops at revocation", async () => {
    setNow(T0);
    const { templeId, slug, admin, gateId } = await setupTemple();
    const created = CreatedCounterKey.parse(
      (
        await admin
          .post(`/v1/temples/${templeId}/crowd/counter-keys`)
          .set("origin", ORIGIN)
          .send({ name: "North turnstile", gateId })
          .expect(201)
      ).body,
    );
    expect(created.key).toMatch(/^mdsck_[A-Za-z0-9_-]{32}$/);
    expect(created.key.startsWith(created.keyPrefix)).toBe(true);
    const list = CounterKeyList.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/counter-keys`).expect(200)).body,
    );
    expect(JSON.stringify(list)).not.toContain(created.key);
    expect(list.items[0]).toMatchObject({
      name: "North turnstile",
      gate: { id: gateId, name: "North gate" },
    });

    const api = request(h.app.getHttpServer());
    const send = (key: string | null, body: object) => {
      const r = api.post("/v1/ingest/crowd");
      return (key ? r.set("authorization", `Bearer ${key}`) : r).send(body);
    };
    await send(null, { observations: [{ metric: "QUEUE_LENGTH", value: 10 }] }).expect(401);
    await send("mdsck_wrong", { observations: [{ metric: "QUEUE_LENGTH", value: 10 }] }).expect(401);
    await send(created.key, { observations: [] }).expect(400);
    await send(created.key, { observations: [{ metric: "DENSITY_LEVEL", value: 9 }] }).expect(400);
    await send(created.key, {
      observations: [{ metric: "QUEUE_LENGTH", value: 10, gateId: randomUUID() }],
    }).expect(403);
    const ok = await send(created.key, {
      observations: [
        { metric: "DENSITY_LEVEL", value: 3 },
        { metric: "WAIT_MINUTES", value: 35, observedAt: at(-5).toISOString() },
      ],
    }).expect(202);
    expect(ok.body).toEqual({ accepted: 2 });

    const rows =
      (await sql`select o.gate_id, o.data_class, s.type from crowd_observations o join data_sources s on s.id = o.source_id where o.temple_id = ${templeId}`) as unknown as {
        gate_id: string;
        data_class: string;
        type: string;
      }[];
    expect(rows).toHaveLength(2);
    expect(
      rows.every((r) => r.gate_id === gateId && r.data_class === "OBSERVED" && r.type === "COUNTER_DEVICE"),
    ).toBe(true);
    const crowd = CurrentCrowd.parse((await api.get(`/v1/catalog/temples/${slug}/crowd`).expect(200)).body);
    expect(crowd.zones.find((z) => z.gateId === gateId)!.wait!.value).toEqual({ min: 35, max: 35 });

    const used = CounterKeyList.parse(
      (await admin.get(`/v1/temples/${templeId}/crowd/counter-keys`).expect(200)).body,
    );
    expect(used.items[0]!.lastUsedAt).toBe(T0.toISOString());

    await admin
      .post(`/v1/temples/${templeId}/crowd/counter-keys/${created.id}/revoke`)
      .set("origin", ORIGIN)
      .expect(200);
    await send(created.key, { observations: [{ metric: "QUEUE_LENGTH", value: 10 }] }).expect(401);

    const audit =
      (await sql`select action from audit_log where temple_id = ${templeId} and entity = 'counter_key' order by at`) as unknown as {
        action: string;
      }[];
    expect(audit.map((a) => a.action)).toEqual(["crowd.counter_key_created", "crowd.counter_key_revoked"]);
  });

  it("limits each device to 30 batches a minute and keeps key management to temple admins", async () => {
    setNow(T0);
    const { templeId, admin } = await setupTemple();
    const created = CreatedCounterKey.parse(
      (
        await admin
          .post(`/v1/temples/${templeId}/crowd/counter-keys`)
          .set("origin", ORIGIN)
          .send({ name: "Staff counting app" })
          .expect(201)
      ).body,
    );
    const api = request(h.app.getHttpServer());
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) {
      const r = await api
        .post("/v1/ingest/crowd")
        .set("authorization", `Bearer ${created.key}`)
        .send({ observations: [{ metric: "QUEUE_LENGTH", value: i }] });
      codes.push(r.status);
    }
    expect(codes.slice(0, 30).every((c) => c === 202)).toBe(true);
    expect(codes[30]).toBe(429);

    const stranger = await signIn(h, uniqueEmail("x"));
    await stranger.get(`/v1/temples/${templeId}/crowd/counter-keys`).expect(403);
    await stranger
      .post(`/v1/temples/${templeId}/crowd/counter-keys`)
      .set("origin", ORIGIN)
      .send({ name: "Mine" })
      .expect(403);
  });

  // ---------------------------------------------------------------- the Python forecaster, end to end

  it.skipIf(!hasUv && !requireForecaster)(
    "runs the Python forecaster on simulated history and serves its SIMULATED forecast",
    async () => {
      const { templeId, slug, admin, typeId } = await setupTemple();
      // Real time here: the forecaster reads the clock of this machine.
      // 22 days, not 21: late in the IST evening the oldest day falls after closing and has no hours, and the
      // backtest needs 14 full training days before its 7-day holdout.
      await h.app.get(SimulatorService).backfill(templeId, null, 22);
      execFileSync(
        "uv",
        ["run", "python", "-m", "mds_intelligence.forecast.job", "--horizon-days", "7", "--temple", slug],
        {
          cwd: INTELLIGENCE,
          env: { ...process.env, DATABASE_URL },
          stdio: "pipe",
        },
      );
      const fc = CrowdForecast.parse(
        (await request(h.app.getHttpServer()).get(`/v1/catalog/temples/${slug}/crowd/forecast`).expect(200))
          .body,
      );
      expect(fc.forecast).toMatchObject({
        dataClass: "SIMULATED",
        stale: false,
        method: "seasonal-festival-v1",
      });
      expect(fc.forecast!.value.cells.length).toBeGreaterThan(20);
      expect(fc.model!.maeMinutes).not.toBeNull();
      for (const c of fc.forecast!.value.cells) expect(c.lo <= c.p50 && c.p50 <= c.hi).toBe(true);

      const runs = ModelRunList.parse(
        (await admin.get(`/v1/temples/${templeId}/crowd/model-runs`).expect(200)).body,
      );
      expect(runs.items[0]).toMatchObject({ status: "OK", dataClass: "SIMULATED" });

      const date = addDays(istToday(new Date()), 1);
      const rec = Recommendations.parse(
        (
          await request(h.app.getHttpServer())
            .get(`/v1/catalog/temples/${slug}/darshan-types/${typeId}/recommendations?date=${date}`)
            .expect(200)
        ).body,
      );
      expect(rec).toMatchObject({ basis: "FORECAST", basisDataClass: "SIMULATED" });

      const sys = SystemStatus.parse((await platform.agent.get("/v1/admin/system").expect(200)).body);
      expect(sys.jobs.find((j) => j.name === "forecast")).toMatchObject({ status: "OK" });
    },
    120_000,
  );
});
