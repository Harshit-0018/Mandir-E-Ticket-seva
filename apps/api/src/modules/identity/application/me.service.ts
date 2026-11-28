import { Inject, Injectable } from "@nestjs/common";
import { BookingMode, type MeResponse, SupportedLocale, TempleRole, type UpdateMeBody } from "@mds/contracts";
import { and, asc, eq } from "drizzle-orm";
import type { Principal } from "../../../common/auth/principal.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { AuditService } from "../../audit/index.js";
import { memberships, temples } from "../../tenancy/infra/schema.js";
import { users } from "../infra/schema.js";

@Injectable()
export class MeService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async get(p: Principal): Promise<MeResponse> {
    const [user] = await this.db.select().from(users).where(eq(users.id, p.userId)).limit(1);
    const rows = await this.db
      .select({
        membershipId: memberships.id,
        templeId: temples.id,
        templeSlug: temples.slug,
        templeName: temples.name,
        bookingMode: temples.bookingMode,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(temples, eq(temples.id, memberships.templeId))
      .where(and(eq(memberships.userId, p.userId), eq(memberships.status, "ACTIVE")))
      .orderBy(asc(temples.name));

    return {
      id: p.userId,
      email: p.email,
      name: user?.name ?? "",
      preferredLocale: SupportedLocale.parse(user?.preferredLocale ?? "en"),
      platformRoles: p.platformRoles,
      memberships: rows.map((r) => ({
        ...r,
        bookingMode: BookingMode.parse(r.bookingMode),
        role: TempleRole.parse(r.role),
      })),
    };
  }

  async update(p: Principal, body: UpdateMeBody, requestId?: string): Promise<MeResponse> {
    await this.db.transaction(async (tx) => {
      const [before] = await tx
        .select({ name: users.name, preferredLocale: users.preferredLocale })
        .from(users)
        .where(eq(users.id, p.userId))
        .for("update");
      const [after] = await tx
        .update(users)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(users.id, p.userId))
        .returning({ name: users.name, preferredLocale: users.preferredLocale });
      await this.audit.record(tx, {
        actor: p,
        action: "user.profile_updated",
        entity: "user",
        entityId: p.userId,
        before: before ?? null,
        after: after ?? null,
        requestId,
      });
    });
    return this.get({ ...p, name: body.name ?? p.name });
  }
}
