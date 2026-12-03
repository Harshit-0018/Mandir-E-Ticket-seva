import { Inject, Injectable } from "@nestjs/common";
import type { SimulateResult } from "@mds/contracts";
import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { LiveBus } from "../../../infra/live/live.module.js";
import { AuditService } from "../../audit/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { simulatedQueue, simulationTicks } from "../domain/simulator.js";
import { crowdObservations, dataSources } from "../infra/schema.js";
import { CrowdSettingsService } from "./crowd-settings.service.js";
import { InsightsService } from "./insights.service.js";
import { ObservationService } from "./observation.service.js";

type Actor = Pick<Principal, "userId" | "email">;

/** Live demo data every 10 minutes. */
export const LIVE_TICK_MINUTES = 10;

/**
 * Demo simulator (LLD §6.6). Writes SIMULATED queue observations through the normal ingestion path (source →
 * observation → snapshot), so provenance is exercised end to end. Only DEMO temples: the database refuses a
 * simulated source anywhere else.
 */
@Injectable()
export class SimulatorService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(LiveBus) private readonly live: LiveBus,
    @Inject(CrowdSettingsService) private readonly settings: CrowdSettingsService,
    @Inject(ObservationService) private readonly observations: ObservationService,
    @Inject(InsightsService) private readonly insights: InsightsService,
  ) {}

  /** Generates `days` of history up to now (idempotent: existing ticks are skipped) and rebuilds the pattern. */
  async backfill(
    templeId: string,
    actor: Actor | null,
    days: number,
    requestId?: string,
  ): Promise<SimulateResult> {
    const [t] = await this.db
      .select({ mode: temples.bookingMode })
      .from(temples)
      .where(eq(temples.id, templeId));
    if (!t) throw new AppException("NOT_FOUND", 404, "Temple not found");
    if (t.mode !== "DEMO") {
      throw new AppException(
        "BOOKING_MODE_NOT_SUPPORTED",
        422,
        "Simulation is only for demo temples",
        "Simulated crowd data can never be attached to a real temple.",
      );
    }
    const now = this.clock.now();
    const from = new Date(now.getTime() - days * 86_400_000);
    const result = await this.db.transaction(async (tx) => {
      const src = await this.settings.ensureSource(tx, templeId, "SIMULATOR", actor?.userId ?? null);
      const existing = await tx
        .select({ at: crowdObservations.observedAt })
        .from(crowdObservations)
        .where(
          and(
            eq(crowdObservations.sourceId, src.id),
            isNull(crowdObservations.gateId),
            gte(crowdObservations.observedAt, from),
            lt(crowdObservations.observedAt, now),
          ),
        );
      const have = new Set(existing.map((r) => r.at.getTime()));
      let observations = 0;
      let snapshots = 0;
      for (const at of simulationTicks(from, now)) {
        if (have.has(at.getTime())) continue;
        const q = simulatedQueue(templeId, at);
        if (q === null) continue;
        await tx.insert(crowdObservations).values({
          templeId,
          gateId: null,
          sourceId: src.id,
          observedAt: at,
          metric: "QUEUE_LENGTH",
          value: q,
          dataClass: "SIMULATED",
        });
        observations++;
        if (await this.observations.recompute(tx, templeId, null, at, true)) snapshots++;
      }
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "crowd.simulation_generated",
        entity: "data_source",
        entityId: src.id,
        after: { days, observations },
        requestId,
      });
      return { observations, snapshots };
    });
    await this.insights.rebuild(templeId);
    this.live.publish({ templeId, type: "crowd" });
    return result;
  }

  /**
   * Worker tick: one simulated observation per LIVE_TICK_MINUTES for every active DEMO temple with a simulator.
   * Ticks are aligned and de-duplicated under an advisory lock, so several workers never double-write.
   */
  async tick(): Promise<number> {
    const now = this.clock.now();
    const step = LIVE_TICK_MINUTES * 60_000;
    const at = new Date(Math.floor(now.getTime() / step) * step);
    const sims = await this.db
      .select({ templeId: dataSources.templeId, id: dataSources.id })
      .from(dataSources)
      .innerJoin(temples, eq(temples.id, dataSources.templeId))
      .where(
        and(
          eq(dataSources.type, "SIMULATOR"),
          eq(dataSources.status, "ACTIVE"),
          eq(temples.bookingMode, "DEMO"),
          eq(temples.status, "ACTIVE"),
        ),
      );
    let n = 0;
    for (const s of sims) {
      const q = simulatedQueue(s.templeId, at);
      if (q === null) continue;
      const wrote = await this.db.transaction(async (tx) => {
        const [lock] = await tx.execute<{ ok: boolean }>(
          sql`select pg_try_advisory_xact_lock(hashtext(${`crowd-sim:${s.templeId}`})) as ok`,
        );
        if (!lock?.ok) return false;
        const [exists] = await tx
          .select({ id: crowdObservations.id })
          .from(crowdObservations)
          .where(and(eq(crowdObservations.sourceId, s.id), eq(crowdObservations.observedAt, at)))
          .limit(1);
        if (exists) return false;
        await tx.insert(crowdObservations).values({
          templeId: s.templeId,
          gateId: null,
          sourceId: s.id,
          observedAt: at,
          metric: "QUEUE_LENGTH",
          value: q,
          dataClass: "SIMULATED",
        });
        await this.observations.recompute(tx, s.templeId, null, now, true);
        return true;
      });
      if (wrote) {
        this.live.publish({ templeId: s.templeId, type: "crowd" });
        n++;
      }
    }
    return n;
  }
}
