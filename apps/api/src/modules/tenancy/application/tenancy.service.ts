import { Inject, Injectable } from "@nestjs/common";
import {
  type AcceptInvitationBody,
  BookingMode,
  type CreateTempleBody,
  type InviteMemberBody,
  type MemberList,
  MembershipStatus,
  type TempleRole,
  TempleRole as TempleRoleSchema,
  TempleStatus,
  type TempleTenant,
  type UpdateMembershipBody,
} from "@mds/contracts";
import { and, asc, desc, eq, isNull, gt, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import {
  PG_CHECK_VIOLATION,
  PG_UNIQUE_VIOLATION,
  pgConstraint,
  pgErrorCode,
  type Tx,
} from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { users } from "../../identity/infra/schema.js";
import { OutboxWriter } from "../../outbox/index.js";
import {
  generateInvitationToken,
  hashInvitationToken,
  invitationExpiry,
  invitationState,
} from "../domain/invitation.js";
import { invitations, memberships, temples } from "../infra/schema.js";

export const INVITATION_CREATED = "tenancy.invitation_created";

type TempleRow = typeof temples.$inferSelect;
const toTenant = (t: TempleRow): TempleTenant => ({
  id: t.id,
  directoryVisible: t.directoryVisible,
  slug: t.slug,
  name: t.name,
  bookingMode: BookingMode.parse(t.bookingMode),
  status: TempleStatus.parse(t.status),
  createdAt: t.createdAt.toISOString(),
});

@Injectable()
export class TenancyService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
  ) {}

  // ---------- Platform: temple onboarding ----------

  async createTemple(
    actor: Principal,
    body: CreateTempleBody,
    requestId?: string,
    directoryVisible = true,
  ): Promise<TempleTenant> {
    if (body.bookingMode === "NATIVE") {
      // A new temple has no recorded permission yet (ADR-046): create it as INFO_ONLY, record the permission,
      // then switch online booking on.
      throw new AppException(
        "TEMPLE_NOT_AUTHORISED",
        409,
        "Record permission first",
        "Create the temple as information-only, record its written permission, then switch online booking on.",
      );
    }
    try {
      return await this.db.transaction(async (tx) => {
        const [t] = await tx
          .insert(temples)
          .values({
            slug: body.slug,
            directoryVisible,
            name: body.name,
            bookingMode: body.bookingMode,
            createdBy: actor.userId,
          })
          .returning();
        const temple = t!;
        await this.audit.record(tx, {
          actor,
          templeId: temple.id,
          action: "temple.created",
          entity: "temple",
          entityId: temple.id,
          after: {
            slug: temple.slug,
            name: temple.name,
            bookingMode: temple.bookingMode,
            status: temple.status,
            directoryVisible,
          },
          requestId,
        });
        if (body.adminEmail) {
          await this.createInvitation(tx, actor, temple, body.adminEmail, "temple_admin", requestId);
        }
        return toTenant(temple);
      });
    } catch (err) {
      if (pgErrorCode(err) === PG_UNIQUE_VIOLATION && pgConstraint(err) === "temples_slug_unique") {
        throw new AppException(
          "CONFLICT",
          409,
          "Slug already in use",
          `A temple with slug "${body.slug}" exists.`,
        );
      }
      throw err;
    }
  }

  async setDirectoryVisibility(
    actor: Principal,
    id: string,
    directoryVisible: boolean,
    requestId?: string,
  ): Promise<TempleTenant> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(temples).where(eq(temples.id, id)).for("update");
      if (!row) throw new AppException("NOT_FOUND", 404, "Temple not found");
      if (row.bookingMode === "DEMO" || row.status !== "ACTIVE")
        throw new AppException("CONFLICT", 409, "Only active real temples can change visibility");
      if (row.directoryVisible === directoryVisible) return toTenant(row);
      const [updated] = await tx
        .update(temples)
        .set({ directoryVisible, updatedAt: new Date() })
        .where(eq(temples.id, id))
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId: id,
        entity: "temple",
        entityId: id,
        action: "temple.visibility_changed",
        before: { directoryVisible: row.directoryVisible },
        after: { directoryVisible },
        requestId,
      });
      await this.outbox.enqueue(tx, {
        eventType: "tenancy.visibility_changed",
        aggregateType: "temple",
        aggregateId: id,
        templeId: id,
        payload: { slug: row.slug, directoryVisible },
        requestId,
      });
      return toTenant(updated!);
    });
  }
  async listTemples(): Promise<TempleTenant[]> {
    const rows = await this.db.select().from(temples).orderBy(asc(temples.name));
    return rows.map(toTenant);
  }

  // ---------- Temple: members & invitations ----------

  async listMembers(scope: TempleScope): Promise<MemberList> {
    const members = await this.db
      .select({
        membershipId: memberships.id,
        userId: users.id,
        email: users.email,
        name: users.name,
        role: memberships.role,
        status: memberships.status,
        createdAt: memberships.createdAt,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.templeId, scope.templeId))
      .orderBy(asc(users.email));

    const open = await this.db
      .select()
      .from(invitations)
      .where(
        and(
          eq(invitations.templeId, scope.templeId),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          gt(invitations.expiresAt, sql`now()`),
        ),
      )
      .orderBy(desc(invitations.createdAt));

    return {
      members: members.map((m) => ({
        ...m,
        role: TempleRoleSchema.parse(m.role),
        status: MembershipStatus.parse(m.status),
        createdAt: m.createdAt.toISOString(),
      })),
      invitations: open.map((i) => ({
        invitationId: i.id,
        email: i.email,
        role: TempleRoleSchema.parse(i.role),
        expiresAt: i.expiresAt.toISOString(),
        createdAt: i.createdAt.toISOString(),
      })),
    };
  }

  async invite(
    scope: TempleScope,
    actor: Principal,
    body: InviteMemberBody,
    requestId?: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(and(eq(memberships.templeId, scope.templeId), eq(users.email, body.email)))
        .limit(1);
      if (existing.length > 0) {
        throw new AppException(
          "CONFLICT",
          409,
          "Already a member",
          `${body.email} is already a member of this temple.`,
        );
      }
      const [temple] = await tx.select().from(temples).where(eq(temples.id, scope.templeId));
      await this.createInvitation(tx, actor, temple!, body.email, body.role, requestId);
    });
  }

  async revokeInvitation(
    scope: TempleScope,
    actor: Principal,
    invitationId: string,
    requestId?: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [inv] = await tx
        .update(invitations)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(invitations.id, invitationId),
            eq(invitations.templeId, scope.templeId),
            isNull(invitations.acceptedAt),
            isNull(invitations.revokedAt),
          ),
        )
        .returning();
      if (!inv) throw new AppException("NOT_FOUND", 404, "Invitation not found");
      await this.audit.record(tx, {
        actor,
        templeId: scope.templeId,
        action: "membership.invitation_revoked",
        entity: "invitation",
        entityId: inv.id,
        before: { email: inv.email, role: inv.role },
        requestId,
      });
    });
  }

  async acceptInvitation(
    actor: Principal,
    body: AcceptInvitationBody,
    requestId?: string,
  ): Promise<{ templeId: string; role: TempleRole }> {
    return this.db.transaction(async (tx) => {
      const [inv] = await tx
        .select()
        .from(invitations)
        .where(eq(invitations.tokenHash, hashInvitationToken(body.token)))
        .for("update");
      // Same response for unknown and used tokens: do not reveal which tokens exist.
      if (!inv || invitationState(inv, new Date()) !== "OPEN") {
        throw new AppException(
          "NOT_FOUND",
          404,
          "Invitation not found",
          "This invitation is invalid, used or expired.",
        );
      }
      if (inv.email !== actor.email.toLowerCase()) {
        throw new AppException(
          "FORBIDDEN",
          403,
          "Wrong account",
          "Sign in with the email address the invitation was sent to.",
        );
      }
      const role = TempleRoleSchema.parse(inv.role);
      const [existing] = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.templeId, inv.templeId), eq(memberships.userId, actor.userId)));
      if (existing) {
        throw new AppException("CONFLICT", 409, "Already a member", "You already belong to this temple.");
      }
      const [m] = await tx
        .insert(memberships)
        .values({ userId: actor.userId, templeId: inv.templeId, role, invitedBy: inv.invitedBy })
        .returning();
      await tx
        .update(invitations)
        .set({ acceptedAt: new Date(), acceptedBy: actor.userId })
        .where(eq(invitations.id, inv.id));
      await this.audit.record(tx, {
        actor,
        templeId: inv.templeId,
        action: "membership.created",
        entity: "membership",
        entityId: m!.id,
        after: { userId: actor.userId, email: actor.email, role, via: "invitation" },
        requestId,
      });
      return { templeId: inv.templeId, role };
    });
  }

  async updateMembership(
    scope: TempleScope,
    actor: Principal,
    membershipId: string,
    body: UpdateMembershipBody,
    requestId?: string,
  ): Promise<void> {
    try {
      await this.db.transaction(async (tx) => {
        const [before] = await tx
          .select()
          .from(memberships)
          .where(and(eq(memberships.id, membershipId), eq(memberships.templeId, scope.templeId)))
          .for("update");
        if (!before) throw new AppException("NOT_FOUND", 404, "Member not found");
        const [after] = await tx
          .update(memberships)
          .set({ ...body, updatedAt: new Date() })
          .where(eq(memberships.id, membershipId))
          .returning();
        await this.audit.record(tx, {
          actor,
          templeId: scope.templeId,
          action: "membership.updated",
          entity: "membership",
          entityId: membershipId,
          before: { role: before.role, status: before.status },
          after: { role: after!.role, status: after!.status },
          requestId,
        });
      });
    } catch (err) {
      if (pgErrorCode(err) === PG_CHECK_VIOLATION && pgConstraint(err) === "memberships_last_admin") {
        throw new AppException(
          "CONFLICT",
          409,
          "Last administrator",
          "A temple must keep at least one active temple administrator.",
        );
      }
      throw err;
    }
  }

  // ---------- internals ----------

  private async createInvitation(
    tx: Tx,
    actor: Principal,
    temple: TempleRow,
    email: string,
    role: TempleRole,
    requestId?: string,
  ): Promise<void> {
    // Re-inviting replaces the previous open invitation (e.g. "resend").
    await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(invitations.templeId, temple.id),
          eq(invitations.email, email),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      );
    const token = generateInvitationToken();
    const now = new Date();
    const [inv] = await tx
      .insert(invitations)
      .values({
        templeId: temple.id,
        email,
        role,
        tokenHash: hashInvitationToken(token),
        invitedBy: actor.userId,
        expiresAt: invitationExpiry(now),
      })
      .returning();
    await this.audit.record(tx, {
      actor,
      templeId: temple.id,
      action: "membership.invited",
      entity: "invitation",
      entityId: inv!.id,
      after: { email, role },
      requestId,
    });
    await this.outbox.enqueue(tx, {
      eventType: INVITATION_CREATED,
      aggregateType: "invitation",
      aggregateId: inv!.id,
      templeId: temple.id,
      payload: {
        email,
        role,
        templeName: temple.name,
        inviterName: actor.name || actor.email,
        token,
      },
      redactAfterDispatch: ["token"],
      requestId,
    });
  }
}
