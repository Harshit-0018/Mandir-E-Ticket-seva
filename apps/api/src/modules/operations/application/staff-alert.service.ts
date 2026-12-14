import { Inject, Injectable } from "@nestjs/common";
import type { RaiseStaffAlertBody, StaffAlert, StaffAlertKind, StaffAlertList } from "@mds/contracts";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { AuditService } from "../../audit/index.js";
import { templeGates } from "../../catalog/infra/schema.js";
import { users } from "../../identity/infra/schema.js";
import { staffAlerts } from "../infra/schema.js";

type Actor = Pick<Principal, "userId" | "email">;

/** Alerts older than this drop off the office screens even if nobody resolved them. */
const WINDOW_MS = 12 * 3600 * 1000;

/**
 * Gate to office alerts (ADR-050). Staff at a gate flag a crowd surge, a medical need, a security issue,
 * a lost person or a scanner problem; it shows on the office's operations page until someone resolves
 * it. Raising the same kind at the same gate while one is open returns the open one instead of a
 * duplicate. Nothing is sent outside the console.
 */
@Injectable()
export class StaffAlertService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  async list(templeId: string): Promise<StaffAlertList> {
    const raiser = alias(users, "raiser");
    const resolver = alias(users, "resolver");
    const since = new Date(this.clock.now().getTime() - WINDOW_MS);
    const rows = await this.db
      .select({
        a: staffAlerts,
        gateName: templeGates.name,
        raisedBy: raiser.email,
        resolvedBy: resolver.email,
      })
      .from(staffAlerts)
      .innerJoin(raiser, eq(raiser.id, staffAlerts.raisedBy))
      .leftJoin(resolver, eq(resolver.id, staffAlerts.resolvedBy))
      .leftJoin(templeGates, eq(templeGates.id, staffAlerts.gateId))
      .where(and(eq(staffAlerts.templeId, templeId), gte(staffAlerts.raisedAt, since)))
      .orderBy(desc(staffAlerts.raisedAt))
      .limit(50);
    const items: StaffAlert[] = rows.map((r) => ({
      id: r.a.id,
      kind: r.a.kind as StaffAlertKind,
      gateName: r.gateName ?? null,
      note: r.a.note,
      raisedAt: r.a.raisedAt.toISOString(),
      raisedBy: r.raisedBy,
      resolvedAt: r.a.resolvedAt?.toISOString() ?? null,
      resolvedBy: r.resolvedBy ?? null,
    }));
    return { active: items.filter((i) => !i.resolvedAt), recent: items.filter((i) => i.resolvedAt) };
  }

  async active(templeId: string): Promise<StaffAlert[]> {
    return (await this.list(templeId)).active;
  }

  async raise(
    templeId: string,
    actor: Actor,
    body: RaiseStaffAlertBody,
    requestId?: string,
  ): Promise<StaffAlert> {
    const gateId = body.gateId ?? null;
    if (gateId) {
      const [gate] = await this.db
        .select({ id: templeGates.id })
        .from(templeGates)
        .where(and(eq(templeGates.id, gateId), eq(templeGates.templeId, templeId)));
      if (!gate) throw new AppException("VALIDATION_FAILED", 400, "This gate does not belong to this temple");
    }
    const since = new Date(this.clock.now().getTime() - WINDOW_MS);
    const id = await this.db.transaction(async (tx) => {
      const [open] = await tx
        .select({ id: staffAlerts.id })
        .from(staffAlerts)
        .where(
          and(
            eq(staffAlerts.templeId, templeId),
            eq(staffAlerts.kind, body.kind),
            gateId ? eq(staffAlerts.gateId, gateId) : isNull(staffAlerts.gateId),
            isNull(staffAlerts.resolvedAt),
            gte(staffAlerts.raisedAt, since),
          ),
        );
      if (open) return open.id;
      const [row] = await tx
        .insert(staffAlerts)
        .values({
          templeId,
          kind: body.kind,
          gateId,
          note: body.note || null,
          raisedBy: actor.userId,
          raisedAt: this.clock.now(),
        })
        .returning({ id: staffAlerts.id });
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "operations.staff_alert_raised",
        entity: "staff_alert",
        entityId: row!.id,
        after: { kind: body.kind, gateId, note: body.note || null },
        requestId,
      });
      return row!.id;
    });
    return this.byId(templeId, id);
  }

  async resolve(templeId: string, actor: Actor, alertId: string, requestId?: string): Promise<StaffAlert> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(staffAlerts)
        .set({ resolvedAt: this.clock.now(), resolvedBy: actor.userId })
        .where(
          and(
            eq(staffAlerts.id, alertId),
            eq(staffAlerts.templeId, templeId),
            isNull(staffAlerts.resolvedAt),
          ),
        )
        .returning({ id: staffAlerts.id, kind: staffAlerts.kind });
      if (!row) {
        const [exists] = await tx
          .select({ id: staffAlerts.id })
          .from(staffAlerts)
          .where(and(eq(staffAlerts.id, alertId), eq(staffAlerts.templeId, templeId)));
        if (!exists) throw new AppException("NOT_FOUND", 404, "No alert with this id");
        return; // already resolved: nothing to do
      }
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "operations.staff_alert_resolved",
        entity: "staff_alert",
        entityId: row.id,
        after: { kind: row.kind },
        requestId,
      });
    });
    return this.byId(templeId, alertId);
  }

  private async byId(templeId: string, id: string): Promise<StaffAlert> {
    const all = await this.list(templeId);
    const found = [...all.active, ...all.recent].find((a) => a.id === id);
    if (!found) throw new AppException("NOT_FOUND", 404, "No alert with this id");
    return found;
  }
}
