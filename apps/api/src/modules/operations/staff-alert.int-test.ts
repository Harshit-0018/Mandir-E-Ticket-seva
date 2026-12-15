import postgres from "postgres";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { OpsDashboard, StaffAlert, StaffAlertList } from "@mds/contracts";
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
} from "../../test-support/harness.js";

const NOW = new Date("2026-12-07T04:00:00Z");

describe("gate to office alerts (ADR-052)", () => {
  let h: Harness;
  let sql: postgres.Sql;
  let platform: { agent: Agent };
  let now = NOW;

  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 2 });
    platform = await signInPlatformAdmin(h);
  });
  beforeEach(() => {
    now = NOW;
    vi.spyOn(h.app.get(Clock), "now").mockImplementation(() => now);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  async function setup() {
    const { templeId, admin } = await createTempleWithAdmin(h, platform);
    const [gate] =
      await sql`insert into temple_gates (temple_id, key, name) values (${templeId}, 'east', 'East gate') returning id`;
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
      return { agent, email };
    };
    return { templeId, admin, gateId: gate!.id as string, gate: await invite("gate_staff"), invite };
  }

  it("gate staff raise an alert, the office sees it on the dashboard and resolves it, with audit", async () => {
    const t = await setup();
    const raised = StaffAlert.parse(
      (
        await t.gate.agent
          .post(`/v1/temples/${t.templeId}/staff-alerts`)
          .set("origin", ORIGIN)
          .send({ kind: "CROWD_SURGE", gateId: t.gateId, note: "Queue past the shoe stand" })
          .expect(201)
      ).body,
    );
    expect(raised).toMatchObject({
      kind: "CROWD_SURGE",
      gateName: "East gate",
      note: "Queue past the shoe stand",
      raisedBy: t.gate.email,
      resolvedAt: null,
    });

    // Raising the same thing again at the same gate does not make a second alert.
    const again = await t.gate.agent
      .post(`/v1/temples/${t.templeId}/staff-alerts`)
      .set("origin", ORIGIN)
      .send({ kind: "CROWD_SURGE", gateId: t.gateId })
      .expect(201);
    expect(again.body.id).toBe(raised.id);

    const dash = OpsDashboard.parse(
      (await t.admin.get(`/v1/temples/${t.templeId}/dashboard`).expect(200)).body,
    );
    expect(dash.staffAlerts.map((a) => a.id)).toEqual([raised.id]);

    const resolved = await t.admin
      .post(`/v1/temples/${t.templeId}/staff-alerts/${raised.id}/resolve`)
      .set("origin", ORIGIN)
      .expect(200);
    expect(resolved.body.resolvedAt).not.toBeNull();
    // Resolving twice is harmless.
    await t.admin
      .post(`/v1/temples/${t.templeId}/staff-alerts/${raised.id}/resolve`)
      .set("origin", ORIGIN)
      .expect(200);

    const list = StaffAlertList.parse(
      (await t.admin.get(`/v1/temples/${t.templeId}/staff-alerts`).expect(200)).body,
    );
    expect(list.active).toHaveLength(0);
    expect(list.recent.map((a) => a.id)).toEqual([raised.id]);
    const dashAfter = OpsDashboard.parse(
      (await t.admin.get(`/v1/temples/${t.templeId}/dashboard`).expect(200)).body,
    );
    expect(dashAfter.staffAlerts).toHaveLength(0);

    const audit = await sql`select action from audit_log where entity_id = ${raised.id} order by at`;
    expect(audit.map((a) => a.action)).toEqual([
      "operations.staff_alert_raised",
      "operations.staff_alert_resolved",
    ]);
  });

  it("checks permissions, the gate's temple and the input", async () => {
    const t = await setup();
    const other = await setup();
    const editor = await t.invite("content_editor");
    await editor.agent
      .post(`/v1/temples/${t.templeId}/staff-alerts`)
      .set("origin", ORIGIN)
      .send({ kind: "MEDICAL" })
      .expect(403);
    await t.gate.agent
      .post(`/v1/temples/${t.templeId}/staff-alerts`)
      .set("origin", ORIGIN)
      .send({ kind: "MEDICAL", gateId: other.gateId })
      .expect(400);
    await t.gate.agent
      .post(`/v1/temples/${t.templeId}/staff-alerts`)
      .set("origin", ORIGIN)
      .send({ kind: "PARTY" })
      .expect(400);
    await t.gate.agent
      .post(`/v1/temples/${t.templeId}/staff-alerts`)
      .set("origin", ORIGIN)
      .send({ kind: "OTHER", note: "x".repeat(301) })
      .expect(400);
    // Another temple's staff cannot see or resolve this temple's alerts.
    const mine = await t.gate.agent
      .post(`/v1/temples/${t.templeId}/staff-alerts`)
      .set("origin", ORIGIN)
      .send({ kind: "LOST_PERSON", note: "Child in a red shirt" })
      .expect(201);
    await other.admin.get(`/v1/temples/${t.templeId}/staff-alerts`).expect(403);
    await other.admin
      .post(`/v1/temples/${other.templeId}/staff-alerts/${mine.body.id}/resolve`)
      .set("origin", ORIGIN)
      .expect(404);
  });

  it("drops alerts older than 12 hours from the office screens", async () => {
    const t = await setup();
    await t.gate.agent
      .post(`/v1/temples/${t.templeId}/staff-alerts`)
      .set("origin", ORIGIN)
      .send({ kind: "SCANNER_PROBLEM" })
      .expect(201);
    now = new Date(NOW.getTime() + 13 * 3600 * 1000);
    const list = StaffAlertList.parse(
      (await t.admin.get(`/v1/temples/${t.templeId}/staff-alerts`).expect(200)).body,
    );
    expect(list.active).toHaveLength(0);
  });
});
