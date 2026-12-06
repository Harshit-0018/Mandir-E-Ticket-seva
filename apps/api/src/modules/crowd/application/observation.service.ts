import { Inject, Injectable } from "@nestjs/common";
import {
  CROWD_MAX_AGE_HOURS,
  type CrowdLevel,
  type CrowdMetric,
  type CurrentCrowd,
  type DataClass,
  DEFAULT_ALERT_WAIT_MINUTES,
  type DataSourceType,
  type Observation,
  type ObservationList,
  type ProvenancedValue,
  type RecordObservationBody,
  type WaitRange,
  type ZoneCrowd,
} from "@mds/contracts";
import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { LiveBus } from "../../../infra/live/live.module.js";
import { AuditService } from "../../audit/index.js";
import { templeGates } from "../../catalog/infra/schema.js";
import { users } from "../../identity/infra/schema.js";
import { CheckInStatsService } from "../../ticketing/index.js";
import { estimate, isStale, type ObsInput, throughputFromAdmissions } from "../domain/estimator.js";
import { zoneVigilance } from "../domain/vigilance.js";
import { crowdObservations, crowdSnapshots, dataSources } from "../infra/schema.js";
import { CrowdSettingsService } from "./crowd-settings.service.js";

type Actor = Pick<Principal, "userId" | "email">;
type SnapshotRow = typeof crowdSnapshots.$inferSelect;

/** Admissions in this window give the live throughput. */
const THROUGHPUT_WINDOW_MIN = 15;
const LATE_REPORT_MS = 2 * 3_600_000;

/**
 * Observations → snapshots → current crowd (LLD §6.2). Each new observation recomputes the snapshot of its
 * zone (a gate, or the temple as a whole) inside the same transaction; readers only ever see snapshots.
 */
@Injectable()
export class ObservationService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(LiveBus) private readonly live: LiveBus,
    @Inject(CrowdSettingsService) private readonly settings: CrowdSettingsService,
    @Inject(CheckInStatsService) private readonly checkIns: CheckInStatsService,
  ) {}

  async record(
    templeId: string,
    actor: Actor,
    body: RecordObservationBody,
    requestId?: string,
  ): Promise<Observation> {
    const now = this.clock.now();
    const observedAt = body.observedAt ? new Date(body.observedAt) : now;
    if (
      observedAt.getTime() > now.getTime() + 60_000 ||
      observedAt.getTime() < now.getTime() - LATE_REPORT_MS
    ) {
      throw new AppException("VALIDATION_FAILED", 400, "Observation time out of range", undefined, [
        { path: "observedAt", message: "Must be within the last 2 hours and not in the future" },
      ]);
    }
    const result = await this.db.transaction(async (tx) => {
      let gateName: string | null = null;
      if (body.gateId) {
        const [g] = await tx
          .select({ name: templeGates.name })
          .from(templeGates)
          .where(and(eq(templeGates.id, body.gateId), eq(templeGates.templeId, templeId)));
        if (!g) throw new AppException("NOT_FOUND", 404, "Gate not found");
        gateName = g.name;
      }
      const source = await this.settings.ensureSource(tx, templeId, "STAFF_MANUAL", actor.userId);
      if (source.status !== "ACTIVE") {
        throw new AppException("CONFLICT", 409, "Staff observations are disabled for this temple");
      }
      const [row] = await tx
        .insert(crowdObservations)
        .values({
          templeId,
          gateId: body.gateId,
          sourceId: source.id,
          observedAt,
          metric: body.metric,
          value: body.value,
          dataClass: "OBSERVED",
          recordedBy: actor.userId,
          note: body.note ?? null,
        })
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "crowd.observation_recorded",
        entity: "crowd_observation",
        entityId: row!.id,
        after: {
          gateId: body.gateId,
          metric: body.metric,
          value: body.value,
          observedAt: observedAt.toISOString(),
        },
        requestId,
      });
      await this.recompute(tx, templeId, body.gateId, now);
      return observationDto(row!, gateName, "STAFF_MANUAL", actor.email);
    });
    this.live.publish({ templeId, type: "crowd" });
    return result;
  }

  async list(templeId: string, from: Date, to: Date): Promise<ObservationList> {
    const rows = await this.db
      .select({
        o: crowdObservations,
        gateName: templeGates.name,
        sourceType: dataSources.type,
        email: users.email,
      })
      .from(crowdObservations)
      .innerJoin(dataSources, eq(dataSources.id, crowdObservations.sourceId))
      .leftJoin(templeGates, eq(templeGates.id, crowdObservations.gateId))
      .leftJoin(users, eq(users.id, crowdObservations.recordedBy))
      .where(
        and(
          eq(crowdObservations.templeId, templeId),
          gte(crowdObservations.observedAt, from),
          lte(crowdObservations.observedAt, to),
        ),
      )
      .orderBy(desc(crowdObservations.observedAt))
      .limit(200);
    return {
      items: rows.map((r) => observationDto(r.o, r.gateName, r.sourceType as DataSourceType, r.email)),
    };
  }

  /**
   * Recomputes and stores the snapshot of one zone at `now` from the latest fresh observations. `nominalOnly`
   * ignores live check-in throughput (used when replaying history).
   */
  async recompute(
    tx: Database | Tx,
    templeId: string,
    gateId: string | null,
    now: Date,
    nominalOnly = false,
  ): Promise<SnapshotRow | null> {
    const s = await this.settings.get(templeId, tx);
    const since = new Date(now.getTime() - s.freshnessMinutes * 60_000);
    const latest = await tx
      .selectDistinctOn([crowdObservations.metric], {
        metric: crowdObservations.metric,
        value: crowdObservations.value,
        observedAt: crowdObservations.observedAt,
        sourceId: crowdObservations.sourceId,
        simulated: dataSources.isSimulated,
      })
      .from(crowdObservations)
      .innerJoin(dataSources, eq(dataSources.id, crowdObservations.sourceId))
      .where(
        and(
          eq(crowdObservations.templeId, templeId),
          gateId ? eq(crowdObservations.gateId, gateId) : isNull(crowdObservations.gateId),
          gte(crowdObservations.observedAt, since),
          lte(crowdObservations.observedAt, now),
          eq(dataSources.status, "ACTIVE"),
        ),
      )
      .orderBy(crowdObservations.metric, desc(crowdObservations.observedAt));
    const by = new Map<CrowdMetric, ObsInput>(
      latest.map((r) => [
        r.metric as CrowdMetric,
        { value: r.value, observedAt: r.observedAt, sourceId: r.sourceId, simulated: r.simulated },
      ]),
    );

    let throughput = s.nominalThroughputPerMinute;
    let throughputSource: { sourceId: string; simulated: boolean } | null = null;
    if (!nominalOnly && by.has("QUEUE_LENGTH")) {
      const admitted = await this.checkIns.admittedSince(
        templeId,
        new Date(now.getTime() - THROUGHPUT_WINDOW_MIN * 60_000),
        gateId,
      );
      const rate = throughputFromAdmissions(admitted, THROUGHPUT_WINDOW_MIN);
      if (rate !== null) {
        const src = await this.settings.ensureSource(tx, templeId, "CHECKIN_SYSTEM", null);
        throughput = rate;
        throughputSource = { sourceId: src.id, simulated: src.simulated };
      }
    }

    const draft = estimate({
      now,
      freshnessMinutes: s.freshnessMinutes,
      queue: by.get("QUEUE_LENGTH"),
      wait: by.get("WAIT_MINUTES"),
      density: by.get("DENSITY_LEVEL"),
      throughputPerMinute: throughput,
      throughputSource,
      thresholds: s.levelThresholds,
    });
    if (!draft) return null;
    const [row] = await tx
      .insert(crowdSnapshots)
      .values({ templeId, gateId, ...draft })
      .returning();
    return row!;
  }

  /** Latest snapshot per zone (hidden after CROWD_MAX_AGE_HOURS), with staleness. */
  async current(templeId: string): Promise<CurrentCrowd> {
    const now = this.clock.now();
    const s = await this.settings.get(templeId);
    const rows = await this.db
      .selectDistinctOn([crowdSnapshots.gateId], { snap: crowdSnapshots, gateName: templeGates.name })
      .from(crowdSnapshots)
      .leftJoin(templeGates, eq(templeGates.id, crowdSnapshots.gateId))
      .where(
        and(
          eq(crowdSnapshots.templeId, templeId),
          gte(crowdSnapshots.asOf, new Date(now.getTime() - CROWD_MAX_AGE_HOURS * 3_600_000)),
          lte(crowdSnapshots.asOf, now),
        ),
      )
      .orderBy(crowdSnapshots.gateId, desc(crowdSnapshots.asOf), desc(crowdSnapshots.createdAt));
    const zones: ZoneCrowd[] = rows
      .map(({ snap, gateName }) => {
        const z = zoneDto(snap, gateName, now, s.freshnessMinutes);
        return { ...z, vigilance: zoneVigilance(z, s.alertWaitMinutes ?? DEFAULT_ALERT_WAIT_MINUTES) };
      })
      .sort((a, b) =>
        a.gateId === null ? -1 : b.gateId === null ? 1 : (a.name ?? "").localeCompare(b.name ?? ""),
      );
    return { freshnessMinutes: s.freshnessMinutes, zones, generatedAt: now.toISOString() };
  }
}

function provenance<T>(
  value: T,
  dataClass: string,
  confidence: number | null,
  snap: SnapshotRow,
  method: string,
  now: Date,
  freshness: number,
): ProvenancedValue<T> {
  const cls = dataClass as DataClass;
  return {
    value,
    dataClass: cls,
    asOf: snap.asOf.toISOString(),
    sourceIds: snap.sourceIds,
    // Non-observed values always declare a confidence; a direct simulated value has none to give (0).
    ...(cls === "OBSERVED" ? {} : { confidence: confidence ?? 0 }),
    method,
    stale: isStale(snap.asOf, now, freshness),
  };
}

function zoneDto(
  snap: SnapshotRow,
  gateName: string | null,
  now: Date,
  freshness: number,
): Omit<ZoneCrowd, "vigilance"> {
  const directLevel = snap.levelClass !== "ESTIMATED" && snap.levelConfidence === null;
  const directWait = snap.waitClass !== "ESTIMATED" && snap.waitConfidence === null;
  return {
    gateId: snap.gateId,
    name: snap.gateId ? gateName : null,
    level:
      snap.level && snap.levelClass
        ? provenance(
            snap.level as CrowdLevel,
            snap.levelClass,
            snap.levelConfidence,
            snap,
            directLevel ? "direct-observation" : "queue-thresholds-v1",
            now,
            freshness,
          )
        : null,
    wait:
      snap.waitMin !== null && snap.waitMax !== null && snap.waitClass
        ? provenance<WaitRange>(
            { min: snap.waitMin, max: snap.waitMax },
            snap.waitClass,
            snap.waitConfidence,
            snap,
            directWait ? "direct-observation" : "littles-law-v1",
            now,
            freshness,
          )
        : null,
  };
}

function observationDto(
  o: typeof crowdObservations.$inferSelect,
  gateName: string | null,
  sourceType: DataSourceType,
  recordedBy: string | null,
): Observation {
  return {
    id: o.id,
    gateId: o.gateId,
    gateName,
    metric: o.metric as CrowdMetric,
    value: o.value,
    dataClass: o.dataClass as DataClass,
    sourceId: o.sourceId,
    sourceType,
    observedAt: o.observedAt.toISOString(),
    recordedBy,
    note: o.note,
  };
}
