import { Inject, Injectable } from "@nestjs/common";
import {
  CrowdSettings,
  DEFAULT_CROWD_SETTINGS,
  type DataSource,
  type DataSourceList,
  type DataSourceType,
} from "@mds/contracts";
import { and, asc, eq } from "drizzle-orm";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { crowdSettings, dataSources } from "../infra/schema.js";

type Actor = Pick<Principal, "userId" | "email">;

const SOURCE_NAMES: Partial<Record<DataSourceType, string>> = {
  STAFF_MANUAL: "Staff observations",
  CHECKIN_SYSTEM: "Gate check-ins",
  SIMULATOR: "Demo simulator",
  COUNTER_DEVICE: "Counter devices",
};

/** Per-temple crowd settings and data-source registry. */
@Injectable()
export class CrowdSettingsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  async get(templeId: string, db: Database | Tx = this.db): Promise<CrowdSettings> {
    const [row] = await db.select().from(crowdSettings).where(eq(crowdSettings.templeId, templeId));
    const parsed = CrowdSettings.safeParse(row?.settings);
    return parsed.success ? parsed.data : DEFAULT_CROWD_SETTINGS;
  }

  async update(templeId: string, actor: Actor, s: CrowdSettings, requestId?: string): Promise<CrowdSettings> {
    return this.db.transaction(async (tx) => {
      const before = await this.get(templeId, tx);
      await tx
        .insert(crowdSettings)
        .values({ templeId, settings: s, updatedBy: actor.userId, updatedAt: this.clock.now() })
        .onConflictDoUpdate({
          target: crowdSettings.templeId,
          set: { settings: s, updatedBy: actor.userId, updatedAt: this.clock.now() },
        });
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "crowd.settings_updated",
        entity: "crowd_settings",
        entityId: templeId,
        before: before as unknown as Record<string, unknown>,
        after: s as unknown as Record<string, unknown>,
        requestId,
      });
      return s;
    });
  }

  /** The temple's source of this kind, created on first use (one per kind per temple). */
  async ensureSource(
    tx: Database | Tx,
    templeId: string,
    type: "STAFF_MANUAL" | "CHECKIN_SYSTEM" | "SIMULATOR" | "COUNTER_DEVICE",
    createdBy: string | null,
  ): Promise<{ id: string; simulated: boolean; status: string }> {
    await tx
      .insert(dataSources)
      .values({
        templeId,
        type,
        name: SOURCE_NAMES[type]!,
        isSimulated: type === "SIMULATOR",
        createdBy,
      })
      .onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(dataSources)
      .where(and(eq(dataSources.templeId, templeId), eq(dataSources.type, type)));
    return { id: row!.id, simulated: row!.isSimulated, status: row!.status };
  }

  async listSources(templeId: string): Promise<DataSourceList> {
    const rows = await this.db
      .select()
      .from(dataSources)
      .where(eq(dataSources.templeId, templeId))
      .orderBy(asc(dataSources.createdAt));
    return { items: rows.map(sourceDto) };
  }
}

export function sourceDto(r: typeof dataSources.$inferSelect): DataSource {
  return {
    id: r.id,
    type: r.type as DataSourceType,
    name: r.name,
    isSimulated: r.isSimulated,
    status: r.status as DataSource["status"],
    createdAt: r.createdAt.toISOString(),
  };
}
