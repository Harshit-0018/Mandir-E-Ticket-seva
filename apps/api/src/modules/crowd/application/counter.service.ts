import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  COUNTER_KEY_PREFIX,
  type CounterKey,
  type CounterKeyList,
  type CreateCounterKeyBody,
  type CreatedCounterKey,
  type IngestCrowdBody,
  type IngestResult,
} from "@mds/contracts";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Redis } from "ioredis";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { CACHE_CLIENT } from "../../../infra/cache/cache.module.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { LiveBus } from "../../../infra/live/live.module.js";
import { AuditService } from "../../audit/index.js";
import { templeGates } from "../../catalog/infra/schema.js";
import { temples } from "../../tenancy/infra/schema.js";
import { counterKeys, crowdObservations } from "../infra/schema.js";
import { CrowdSettingsService } from "./crowd-settings.service.js";
import { ObservationService } from "./observation.service.js";

type Actor = Pick<Principal, "userId" | "email">;
type KeyRow = typeof counterKeys.$inferSelect;

/** Each device may send this many batches a minute (on top of the API's per-IP limit). */
export const COUNTER_BATCHES_PER_MINUTE = 30;
/** Active keys a temple may have. */
const MAX_KEYS = 50;
const LATE_REPORT_MS = 2 * 3_600_000;

export function hashKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/**
 * Authorised counter devices (R3, ADR-042): a turnstile, a people counter or a staff counting app sends
 * crowd readings with its own key. Readings are OBSERVED data from the temple's COUNTER_DEVICE source and
 * go through the same snapshot pipeline as staff observations. Only the SHA-256 of a key is stored.
 */
@Injectable()
export class CounterService {
  private readonly log = new Logger(CounterService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CrowdSettingsService) private readonly settings: CrowdSettingsService,
    @Inject(ObservationService) private readonly observations: ObservationService,
    @Inject(LiveBus) private readonly live: LiveBus,
    @Inject(CACHE_CLIENT) private readonly redis: Redis,
  ) {}

  async list(templeId: string): Promise<CounterKeyList> {
    const rows = await this.db
      .select({ k: counterKeys, gateName: templeGates.name })
      .from(counterKeys)
      .leftJoin(templeGates, eq(templeGates.id, counterKeys.gateId))
      .where(eq(counterKeys.templeId, templeId))
      .orderBy(asc(counterKeys.createdAt));
    return { items: rows.map((r) => keyDto(r.k, r.gateName)) };
  }

  async create(
    templeId: string,
    actor: Actor,
    body: CreateCounterKeyBody,
    requestId?: string,
  ): Promise<CreatedCounterKey> {
    const key = COUNTER_KEY_PREFIX + randomBytes(24).toString("base64url");
    return this.db.transaction(async (tx) => {
      let gateName: string | null = null;
      if (body.gateId) {
        const [g] = await tx
          .select({ name: templeGates.name })
          .from(templeGates)
          .where(and(eq(templeGates.id, body.gateId), eq(templeGates.templeId, templeId)));
        if (!g) throw new AppException("NOT_FOUND", 404, "Gate not found");
        gateName = g.name;
      }
      const active = await tx
        .select({ id: counterKeys.id })
        .from(counterKeys)
        .where(and(eq(counterKeys.templeId, templeId), isNull(counterKeys.revokedAt)));
      if (active.length >= MAX_KEYS) {
        throw new AppException(
          "CONFLICT",
          409,
          "Too many device keys",
          `Revoke unused keys first (limit ${MAX_KEYS}).`,
        );
      }
      const [row] = await tx
        .insert(counterKeys)
        .values({
          templeId,
          gateId: body.gateId ?? null,
          name: body.name,
          keyHash: hashKey(key),
          keyPrefix: key.slice(0, COUNTER_KEY_PREFIX.length + 4),
          createdBy: actor.userId,
          createdAt: this.clock.now(),
        })
        .returning();
      await this.settings.ensureSource(tx, templeId, "COUNTER_DEVICE", actor.userId);
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "crowd.counter_key_created",
        entity: "counter_key",
        entityId: row!.id,
        after: { name: body.name, gateId: body.gateId ?? null, keyPrefix: row!.keyPrefix },
        requestId,
      });
      return { ...keyDto(row!, gateName), key };
    });
  }

  async revoke(templeId: string, id: string, actor: Actor, requestId?: string): Promise<CounterKey> {
    return this.db.transaction(async (tx) => {
      const now = this.clock.now();
      const [row] = await tx
        .update(counterKeys)
        .set({ revokedAt: now, revokedBy: actor.userId })
        .where(and(eq(counterKeys.id, id), eq(counterKeys.templeId, templeId), isNull(counterKeys.revokedAt)))
        .returning();
      const [k] = await tx
        .select({ k: counterKeys, gateName: templeGates.name })
        .from(counterKeys)
        .leftJoin(templeGates, eq(templeGates.id, counterKeys.gateId))
        .where(and(eq(counterKeys.id, id), eq(counterKeys.templeId, templeId)));
      if (!k) throw new AppException("NOT_FOUND", 404, "Device key not found");
      if (row) {
        await this.audit.record(tx, {
          actor,
          templeId,
          action: "crowd.counter_key_revoked",
          entity: "counter_key",
          entityId: id,
          before: { name: row.name, keyPrefix: row.keyPrefix },
          requestId,
        });
      }
      return keyDto(k.k, k.gateName);
    });
  }

  /** Readings from a device. The key decides the temple (and gate, when pinned). */
  async ingest(rawKey: string | undefined, body: IngestCrowdBody): Promise<IngestResult> {
    if (!rawKey?.startsWith(COUNTER_KEY_PREFIX) || rawKey.length > 120) throw unauthorised();
    const [key] = await this.db
      .select({ k: counterKeys, templeStatus: temples.status })
      .from(counterKeys)
      .innerJoin(temples, eq(temples.id, counterKeys.templeId))
      .where(eq(counterKeys.keyHash, hashKey(rawKey)));
    if (!key || key.k.revokedAt || key.templeStatus !== "ACTIVE") throw unauthorised();
    await this.limit(key.k.id);

    const k = key.k;
    const now = this.clock.now();
    const items = body.observations.map((o) => {
      if (k.gateId && o.gateId && o.gateId !== k.gateId) {
        throw new AppException("FORBIDDEN", 403, "This device may only report for its own gate");
      }
      const observedAt = o.observedAt ? new Date(o.observedAt) : now;
      if (
        observedAt.getTime() > now.getTime() + 60_000 ||
        observedAt.getTime() < now.getTime() - LATE_REPORT_MS
      ) {
        throw new AppException("VALIDATION_FAILED", 400, "Observation time out of range", undefined, [
          { path: "observedAt", message: "Must be within the last 2 hours and not in the future" },
        ]);
      }
      return { ...o, gateId: k.gateId ?? o.gateId ?? null, observedAt };
    });

    await this.db.transaction(async (tx) => {
      const gateIds = [...new Set(items.map((i) => i.gateId).filter((g): g is string => !!g))];
      if (gateIds.length) {
        const found = await tx
          .select({ id: templeGates.id })
          .from(templeGates)
          .where(and(eq(templeGates.templeId, k.templeId), inArray(templeGates.id, gateIds)));
        if (found.length !== gateIds.length) throw new AppException("NOT_FOUND", 404, "Gate not found");
      }
      const source = await this.settings.ensureSource(tx, k.templeId, "COUNTER_DEVICE", k.createdBy);
      if (source.status !== "ACTIVE") {
        throw new AppException("CONFLICT", 409, "Counter devices are disabled for this temple");
      }
      await tx.insert(crowdObservations).values(
        items.map((i) => ({
          templeId: k.templeId,
          gateId: i.gateId,
          sourceId: source.id,
          observedAt: i.observedAt,
          metric: i.metric,
          value: i.value,
          dataClass: source.simulated ? "SIMULATED" : "OBSERVED",
          recordedBy: null,
          note: `Device: ${k.name}`.slice(0, 200),
        })),
      );
      for (const gateId of new Set(items.map((i) => i.gateId))) {
        await this.observations.recompute(tx, k.templeId, gateId, now);
      }
      await tx.update(counterKeys).set({ lastUsedAt: now }).where(eq(counterKeys.id, k.id));
    });
    this.live.publish({ templeId: k.templeId, type: "crowd" });
    return { accepted: items.length };
  }

  /** Per-key limit in Valkey; allowed when Valkey is down (the per-IP limit still applies). */
  private async limit(keyId: string): Promise<void> {
    const bucket = `mds:ck:${keyId}:${Math.floor(this.clock.now().getTime() / 60_000)}`;
    let n = 0;
    try {
      if (this.redis.status === "wait") await this.redis.connect();
      const [[, count]] = (await this.redis.multi().incr(bucket).expire(bucket, 120).exec()) as [
        [unknown, number],
        unknown,
      ];
      n = count;
    } catch (err) {
      this.log.warn(`Counter limit unavailable: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    if (n > COUNTER_BATCHES_PER_MINUTE) {
      throw new AppException(
        "RATE_LIMITED",
        429,
        "Too many readings",
        "Send at most one batch every 2 seconds.",
      );
    }
  }
}

function unauthorised(): AppException {
  return new AppException(
    "UNAUTHENTICATED",
    401,
    "Device key not accepted",
    "Send a valid, unrevoked key as 'Authorization: Bearer mdsck_…'.",
  );
}

function keyDto(k: KeyRow, gateName: string | null): CounterKey {
  return {
    id: k.id,
    name: k.name,
    gate: k.gateId ? { id: k.gateId, name: gateName ?? "" } : null,
    keyPrefix: k.keyPrefix,
    createdAt: k.createdAt.toISOString(),
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    revokedAt: k.revokedAt?.toISOString() ?? null,
  };
}
