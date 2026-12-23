import { type RequestMethod } from "@nestjs/common";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants.js";
import { MetadataScanner, ModulesContainer, Reflector } from "@nestjs/core";
import { MemberList, MeResponse, ProblemDetails, TempleList } from "@mds/contracts";
import postgres from "postgres";
import type request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PLATFORM_PERMISSION, TEMPLE_PERMISSION } from "../../common/auth/access.js";
import { IS_PUBLIC } from "../../common/auth/decorators.js";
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

describe("tenancy", () => {
  let h: Harness;
  let platform: { email: string; agent: Agent };

  beforeAll(async () => {
    h = await startHarness();
    platform = await signInPlatformAdmin(h);
  });
  afterAll(() => h.close());

  describe("temple onboarding (platform)", () => {
    it("lets a platform admin create and list temples", async () => {
      const slug = uniqueSlug();
      const res = await platform.agent
        .post("/v1/admin/temples")
        .set("origin", ORIGIN)
        .send({ slug, name: "Shri Demo Mandir", bookingMode: "DEMO" })
        .expect(201);
      expect(res.body).toMatchObject({ slug, bookingMode: "DEMO", status: "DRAFT" });
      const list = TempleList.parse((await platform.agent.get("/v1/admin/temples").expect(200)).body);
      expect(list.items.some((t) => t.slug === slug)).toBe(true);
    });

    it("rejects duplicate slugs with 409 and invalid input with 400", async () => {
      const slug = uniqueSlug();
      const body = { slug, name: "Dup", bookingMode: "INFO_ONLY" };
      await platform.agent.post("/v1/admin/temples").set("origin", ORIGIN).send(body).expect(201);
      const dup = await platform.agent.post("/v1/admin/temples").set("origin", ORIGIN).send(body).expect(409);
      expect(ProblemDetails.parse(dup.body).code).toBe("CONFLICT");
      await platform.agent
        .post("/v1/admin/temples")
        .set("origin", ORIGIN)
        .send({ slug: "Bad Slug!", name: "x", bookingMode: "LIVE" })
        .expect(400);
    });

    it("forbids non-platform users from onboarding temples", async () => {
      const devotee = await signIn(h, uniqueEmail("devotee"));
      const res = await devotee
        .post("/v1/admin/temples")
        .set("origin", ORIGIN)
        .send({ slug: uniqueSlug(), name: "Nope", bookingMode: "DEMO" })
        .expect(403);
      expect(ProblemDetails.parse(res.body).code).toBe("FORBIDDEN");
      await devotee.get("/v1/admin/temples").expect(403);
      await devotee
        .patch("/v1/admin/temples/11111111-1111-4111-8111-111111111111/visibility")
        .set("origin", ORIGIN)
        .send({ directoryVisible: true })
        .expect(403);
      await devotee.get("/v1/admin/audit").expect(403);
    });
  });

  describe("invitations and memberships", () => {
    it("invites the first admin by email; accepting creates the membership", async () => {
      const { templeId, adminEmail, admin } = await createTempleWithAdmin(h, platform);
      const me = MeResponse.parse((await admin.get("/v1/me").expect(200)).body);
      expect(me.memberships).toEqual([expect.objectContaining({ templeId, role: "temple_admin" })]);
      const members = MemberList.parse((await admin.get(`/v1/temples/${templeId}/members`).expect(200)).body);
      expect(members.members.map((m) => m.email)).toEqual([adminEmail]);
    });

    it("never keeps the raw invitation token after the email is sent", async () => {
      const { templeId } = await createTempleWithAdmin(h, platform);
      const sql = postgres(DATABASE_URL, { max: 1 });
      const rows = await sql`select payload, dispatched_at from outbox where temple_id = ${templeId}`;
      const inv = await sql`select token_hash from invitations where temple_id = ${templeId}`;
      await sql.end();
      expect(rows[0]!.dispatched_at).not.toBeNull();
      expect(rows[0]!.payload).not.toHaveProperty("token");
      expect(inv[0]!.token_hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it("only the invited email can accept, and only once", async () => {
      const { templeId, admin } = await createTempleWithAdmin(h, platform);
      const inviteeEmail = uniqueEmail("staff");
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email: inviteeEmail, role: "gate_staff" })
        .expect(204);
      await h.dispatcher.runOnce();
      const token = invitationTokenFor(h, inviteeEmail);

      const stranger = await signIn(h, uniqueEmail("stranger"));
      await stranger.post("/v1/invitations/accept").set("origin", ORIGIN).send({ token }).expect(403);

      const invitee = await signIn(h, inviteeEmail);
      await invitee.post("/v1/invitations/accept").set("origin", ORIGIN).send({ token }).expect(200);
      await invitee.post("/v1/invitations/accept").set("origin", ORIGIN).send({ token }).expect(404);
      await invitee
        .post("/v1/invitations/accept")
        .set("origin", ORIGIN)
        .send({ token: "x".repeat(43) })
        .expect(404);
    });

    it("enforces role permissions inside a temple", async () => {
      const { templeId, admin } = await createTempleWithAdmin(h, platform);
      const managerEmail = uniqueEmail("manager");
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email: managerEmail, role: "temple_manager" })
        .expect(204);
      await h.dispatcher.runOnce();
      const manager = await signIn(h, managerEmail);
      await manager
        .post("/v1/invitations/accept")
        .set("origin", ORIGIN)
        .send({ token: invitationTokenFor(h, managerEmail) })
        .expect(200);

      await manager.get(`/v1/temples/${templeId}/members`).expect(200); // members.read
      await manager.get(`/v1/temples/${templeId}/audit`).expect(200); // audit.read
      await manager
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email: uniqueEmail("x"), role: "viewer" })
        .expect(403); // members.manage is admin-only
    });

    it("suspending a member removes their access immediately", async () => {
      const { templeId, admin } = await createTempleWithAdmin(h, platform);
      const viewerEmail = uniqueEmail("viewer");
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email: viewerEmail, role: "temple_manager" })
        .expect(204);
      await h.dispatcher.runOnce();
      const viewer = await signIn(h, viewerEmail);
      await viewer
        .post("/v1/invitations/accept")
        .set("origin", ORIGIN)
        .send({ token: invitationTokenFor(h, viewerEmail) })
        .expect(200);
      await viewer.get(`/v1/temples/${templeId}/members`).expect(200);

      const list = MemberList.parse((await admin.get(`/v1/temples/${templeId}/members`).expect(200)).body);
      const membershipId = list.members.find((m) => m.email === viewerEmail)!.membershipId;
      await admin
        .patch(`/v1/temples/${templeId}/members/${membershipId}`)
        .set("origin", ORIGIN)
        .send({ status: "SUSPENDED" })
        .expect(204);
      await viewer.get(`/v1/temples/${templeId}/members`).expect(403);
    });

    it("refuses to demote or suspend the last active temple admin", async () => {
      const { templeId, admin, adminEmail } = await createTempleWithAdmin(h, platform);
      const list = MemberList.parse((await admin.get(`/v1/temples/${templeId}/members`).expect(200)).body);
      const own = list.members.find((m) => m.email === adminEmail)!.membershipId;
      const res = await admin
        .patch(`/v1/temples/${templeId}/members/${own}`)
        .set("origin", ORIGIN)
        .send({ role: "viewer" })
        .expect(409);
      expect(ProblemDetails.parse(res.body).title).toBe("Last administrator");
      await admin
        .patch(`/v1/temples/${templeId}/members/${own}`)
        .set("origin", ORIGIN)
        .send({ status: "SUSPENDED" })
        .expect(409);
    });

    it("revokes an open invitation so its token no longer works", async () => {
      const { templeId, admin } = await createTempleWithAdmin(h, platform);
      const email = uniqueEmail("revoked");
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email, role: "viewer" })
        .expect(204);
      await h.dispatcher.runOnce();
      const token = invitationTokenFor(h, email);
      const list = MemberList.parse((await admin.get(`/v1/temples/${templeId}/members`).expect(200)).body);
      const inv = list.invitations.find((i) => i.email === email)!;
      await admin
        .delete(`/v1/temples/${templeId}/invitations/${inv.invitationId}`)
        .set("origin", ORIGIN)
        .expect(204);
      const invitee = await signIn(h, email);
      await invitee.post("/v1/invitations/accept").set("origin", ORIGIN).send({ token }).expect(404);
    });

    it("does not invite someone who is already a member", async () => {
      const { templeId, admin, adminEmail } = await createTempleWithAdmin(h, platform);
      await admin
        .post(`/v1/temples/${templeId}/invitations`)
        .set("origin", ORIGIN)
        .send({ email: adminEmail, role: "viewer" })
        .expect(409);
    });
  });

  describe("tenant isolation (ADR-012)", () => {
    it("a temple admin cannot read or change another temple through any endpoint", async () => {
      const a = await createTempleWithAdmin(h, platform);
      const b = await createTempleWithAdmin(h, platform);
      const bMembers = MemberList.parse(
        (await b.admin.get(`/v1/temples/${b.templeId}/members`).expect(200)).body,
      );
      const bMembership = bMembers.members[0]!.membershipId;
      const fakeId = "00000000-0000-4000-8000-000000000000";

      const attempts: [string, Promise<request.Response>][] = [
        ["GET members", a.admin.get(`/v1/temples/${b.templeId}/members`)],
        ["GET audit", a.admin.get(`/v1/temples/${b.templeId}/audit`)],
        [
          "POST invitation",
          a.admin
            .post(`/v1/temples/${b.templeId}/invitations`)
            .set("origin", ORIGIN)
            .send({ email: uniqueEmail("x"), role: "viewer" }),
        ],
        [
          "DELETE invitation",
          a.admin.delete(`/v1/temples/${b.templeId}/invitations/${fakeId}`).set("origin", ORIGIN),
        ],
        [
          "PATCH member",
          a.admin
            .patch(`/v1/temples/${b.templeId}/members/${bMembership}`)
            .set("origin", ORIGIN)
            .send({ role: "viewer" }),
        ],
      ];
      for (const [label, p] of attempts) {
        const res = await p;
        expect(res.status, label).toBe(403);
      }
      // Using one's own temple id with another temple's membership id must not reach it either.
      await a.admin
        .patch(`/v1/temples/${a.templeId}/members/${bMembership}`)
        .set("origin", ORIGIN)
        .send({ role: "viewer" })
        .expect(404);
    });

    it("platform admins do not get silent access to temple workspaces", async () => {
      const t = await createTempleWithAdmin(h, platform);
      await platform.agent.get(`/v1/temples/${t.templeId}/members`).expect(403);
    });

    it("every route is either public, temple-guarded, platform-guarded or self-scoped", () => {
      const modules = h.app.get(ModulesContainer);
      const scanner = new MetadataScanner();
      const reflector = new Reflector();
      // Self-scoped routes act only on the signed-in user's own data (queries filter by user id; the booking
      // integration tests check that other users get 404).
      const selfScoped = new Set([
        "/me",
        "/invitations/accept",
        "/holds",
        "/holds/:holdId",
        "/bookings",
        "/me/bookings",
        "/me/circle", // My membership only. CircleService checks membership, ownership and organiser actions.
        "/me/export",
        "/bookings/:ref",
        "/bookings/:ref/cancel",
        "/bookings/:ref/pass",
        "/waitlist",
        "/me/waitlist",
        "/waitlist/:entryId/leave",
        // Push devices are registered to and removed from the signed-in account only (push.int-test.ts).
        "/me/attendees",
        "/me/attendees/:attendeeId",
        "/me/push-devices",
        "/me/push-devices/unregister",
        // Payments are for the signed-in person's own holds and bookings (payments.int-test.ts, ADR-047).
        "/payments/orders",
        "/payments/verify",
        "/bookings/:ref/payment",
        // "Notify me when crowd is low": the signed-in person's own requests (crowd.int-test.ts, ADR-054).
        "/me/crowd-watches",
        "/me/crowd-watches/:slug",
        // Only the signed-in visitor's token (demo-queue.int-test.ts, ADR-066).
        "/me/demo-queue/:ref",
      ]);
      const unguarded: string[] = [];

      const controllers = [...modules.values()].flatMap((m) => [...m.controllers.values()]);
      expect(controllers.length).toBeGreaterThan(3);
      for (const wrapper of controllers) {
        const instance = wrapper.instance as object | undefined;
        if (!instance || !wrapper.metatype) continue;
        const base = String(reflector.get<string>(PATH_METADATA, wrapper.metatype) ?? "");
        const classPublic = reflector.get<boolean>(IS_PUBLIC, wrapper.metatype);
        for (const name of scanner.getAllMethodNames(Object.getPrototypeOf(instance))) {
          const handler = (instance as Record<string, unknown>)[name] as object;
          const method = reflector.get<RequestMethod>(METHOD_METADATA, handler as never);
          if (method === undefined) continue;
          const path =
            `/${[base, String(reflector.get<string>(PATH_METADATA, handler as never) ?? "")].filter(Boolean).join("/")}`
              .replace(/\/+/g, "/")
              .replace(/\/$/, "");
          const isPublic = classPublic || reflector.get<boolean>(IS_PUBLIC, handler as never);
          const temple = reflector.get(TEMPLE_PERMISSION, handler as never);
          const platformPerm = reflector.get(PLATFORM_PERMISSION, handler as never);
          if (path.includes(":templeId") && !temple) unguarded.push(`${path} (missing temple permission)`);
          if (path.startsWith("/admin") && !platformPerm)
            unguarded.push(`${path} (missing platform permission)`);
          if (!isPublic && !temple && !platformPerm && !selfScoped.has(path)) unguarded.push(path);
        }
      }
      expect(unguarded).toEqual([]);
    });
  });
});
