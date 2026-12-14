import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type TemplePermission, type TempleRole, templeRoleAllows } from "@mds/contracts";
import type request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Agent,
  createTempleWithAdmin,
  type Harness,
  invitationTokenFor,
  ORIGIN,
  signIn,
  signInPlatformAdmin,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";

/**
 * Access matrix generated from the published API description, so every temple endpoint (including ones
 * added later) is covered: another temple's administrator is refused everywhere, and each staff role is
 * refused exactly where its permissions say so. Guards run before validation, so empty bodies are enough.
 */
type Route = {
  method: "get" | "post" | "put" | "patch" | "delete";
  path: string;
  permission: TemplePermission;
};

const spec = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../openapi.json", import.meta.url)), "utf8"),
) as { paths: Record<string, Record<string, { responses?: Record<string, { description?: string }> }>> };

const ROUTES: Route[] = Object.entries(spec.paths)
  .filter(([p]) => p.startsWith("/v1/temples/{templeId}"))
  .flatMap(([path, ops]) =>
    Object.entries(ops).flatMap(([method, op]) => {
      const m = /Requires temple permission ([a-z.]+)/.exec(op.responses?.["403"]?.description ?? "");
      return m ? [{ method: method as Route["method"], path, permission: m[1] as TemplePermission }] : [];
    }),
  );

const FAKE = "00000000-0000-4000-8000-000000000000";
const call = (agent: Agent, r: Route, templeId: string): Promise<request.Response> => {
  const url = r.path.replace("{templeId}", templeId).replace(/\{[a-zA-Z]+\}/g, FAKE);
  const req = agent[r.method](url).set("origin", ORIGIN).set("idempotency-key", crypto.randomUUID());
  return r.method === "get" || r.method === "delete" ? req : req.send({});
};

describe("access matrix for every temple endpoint", () => {
  let h: Harness;
  let platform: { agent: Agent };

  beforeAll(async () => {
    h = await startHarness();
    platform = await signInPlatformAdmin(h);
  });
  afterAll(async () => {
    await h.close();
  });

  async function member(admin: Agent, templeId: string, role: TempleRole): Promise<Agent> {
    const email = uniqueEmail(role);
    await admin
      .post(`/v1/temples/${templeId}/invitations`)
      .set("origin", ORIGIN)
      .send({ email, role })
      .expect(204);
    await h.dispatcher.runOnce();
    const agent = await signIn(h, email);
    await agent
      .post("/v1/invitations/accept")
      .set("origin", ORIGIN)
      .send({ token: invitationTokenFor(h, email) })
      .expect(200);
    return agent;
  }

  it("covers the operations endpoints", () => {
    expect(ROUTES.length).toBeGreaterThan(50);
    for (const p of [
      "/dashboard",
      "/bookings",
      "/check-ins",
      "/staff-alerts",
      "/emergency",
      "/reports/daily",
    ])
      expect(
        ROUTES.some((r) => r.path.endsWith(p)),
        p,
      ).toBe(true);
  });

  it("refuses another temple's administrator on every temple endpoint", async () => {
    const a = await createTempleWithAdmin(h, platform);
    const b = await createTempleWithAdmin(h, platform);
    for (const r of ROUTES) {
      const res = await call(a.admin, r, b.templeId);
      expect(res.status, `${r.method.toUpperCase()} ${r.path}`).toBe(403);
    }
  });

  it.each<TempleRole>(["gate_staff", "viewer", "content_editor", "ops_officer"])(
    "lets a %s use only what the role allows",
    async (role) => {
      const t = await createTempleWithAdmin(h, platform);
      const agent = await member(t.admin, t.templeId, role);
      for (const r of ROUTES) {
        const res = await call(agent, r, t.templeId);
        const label = `${role} ${r.method.toUpperCase()} ${r.path} (${r.permission})`;
        if (templeRoleAllows(role, r.permission)) expect(res.status, label).not.toBe(403);
        else expect(res.status, label).toBe(403);
      }
    },
  );
});
