import { Inject, Injectable } from "@nestjs/common";
import type { AuditEntry, AuditPage, AuditQuery } from "@mds/contracts";
import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { auditLog } from "../infra/schema.js";

export interface AuditRecord {
  actor: Pick<Principal, "userId" | "email"> | null;
  templeId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  requestId?: string | undefined;
}

const encodeCursor = (at: Date, id: string) => Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [at, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const date = new Date(at ?? "");
  if (!id || Number.isNaN(date.getTime())) throw new AppException("VALIDATION_FAILED", 400, "Invalid cursor");
  return { at: date, id };
}

@Injectable()
export class AuditService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /** Must be called inside the use case's transaction so the audit entry commits with the change. */
  async record(tx: Tx, r: AuditRecord): Promise<void> {
    await tx.insert(auditLog).values({
      actorId: r.actor?.userId ?? null,
      actorEmail: r.actor?.email || null,
      templeId: r.templeId ?? null,
      action: r.action,
      entity: r.entity,
      entityId: r.entityId ?? null,
      before: r.before ?? null,
      after: r.after ?? null,
      requestId: r.requestId ?? null,
    });
  }

  listForTemple(scope: TempleScope, q: AuditQuery): Promise<AuditPage> {
    return this.list(q, eq(auditLog.templeId, scope.templeId));
  }

  listAll(q: AuditQuery): Promise<AuditPage> {
    return this.list(q);
  }

  private async list(q: AuditQuery, scopeFilter?: SQL): Promise<AuditPage> {
    const filters: (SQL | undefined)[] = [scopeFilter];
    if (q.action) filters.push(eq(auditLog.action, q.action));
    if (q.cursor) {
      const c = decodeCursor(q.cursor);
      filters.push(or(lt(auditLog.at, c.at), and(eq(auditLog.at, c.at), lt(auditLog.id, c.id))));
    }
    const rows = await this.db
      .select()
      .from(auditLog)
      .where(and(...filters))
      .orderBy(desc(auditLog.at), desc(auditLog.id))
      .limit(q.limit + 1);

    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    const items: AuditEntry[] = page.map((r) => ({
      id: r.id,
      at: r.at.toISOString(),
      actorId: r.actorId,
      actorEmail: r.actorEmail,
      templeId: r.templeId,
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      before: r.before,
      after: r.after,
    }));
    return { items, nextCursor: rows.length > q.limit && last ? encodeCursor(last.at, last.id) : null };
  }
}
