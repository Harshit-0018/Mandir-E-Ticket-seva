import { Inject, Injectable } from "@nestjs/common";
import {
  CROWD_LOW_EVENT,
  type CrowdLowPayload,
  type CrowdWatch,
  type CrowdWatchList,
  MAX_CROWD_WATCHES,
} from "@mds/contracts";
import { and, asc, eq, gt, isNull, lt, lte, or, type SQL } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { CatalogQueryService } from "../../catalog/index.js";
import { PushService } from "../../notifications/index.js";
import { OutboxWriter } from "../../outbox/index.js";
import { istToday } from "../../scheduling/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { crowdWatches } from "../infra/schema.js";
import { istDayEnd } from "./forecast.service.js";
import { OutlookService } from "./outlook.service.js";
import { PublicTempleResolver } from "./public-temple.resolver.js";

/** Readings that may wake someone up: a fresh report or count, never a forecast or the usual pattern. */
const REPORTED = new Set(["OBSERVED", "STAFF_REPORTED", "ESTIMATED", "SIMULATED"]);

/**
 * "Notify me when crowd is low" (R4, ADR-054). A devotee asks once per temple; the crowd sweep sends one
 * push the first time that temple's own outlook shows LOW from a fresh reading, then closes the request.
 * Requests close by themselves at the end of the day in India.
 */
@Injectable()
export class CrowdWatchService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(PublicTempleResolver) private readonly resolver: PublicTempleResolver,
    @Inject(OutlookService) private readonly outlook: OutlookService,
    @Inject(CatalogQueryService) private readonly catalog: CatalogQueryService,
    @Inject(PushService) private readonly push: PushService,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
  ) {}

  async list(userId: string): Promise<CrowdWatchList> {
    const now = this.clock.now();
    const rows = await this.db
      .select({
        slug: temples.slug,
        name: temples.name,
        createdAt: crowdWatches.createdAt,
        expiresAt: crowdWatches.expiresAt,
      })
      .from(crowdWatches)
      .innerJoin(temples, eq(temples.id, crowdWatches.templeId))
      .where(
        and(
          eq(crowdWatches.userId, userId),
          isNull(crowdWatches.notifiedAt),
          gt(crowdWatches.expiresAt, now),
        ),
      )
      .orderBy(asc(crowdWatches.createdAt));
    return {
      items: rows.map((r): CrowdWatch => ({
        templeSlug: r.slug,
        templeName: r.name,
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
      })),
    };
  }

  /** Idempotent: asking again for the same temple keeps the one open request. */
  async watch(userId: string, templeSlug: string): Promise<CrowdWatch> {
    const templeId = await this.resolver.idOf(templeSlug);
    if ((await this.push.deviceCount(userId)) === 0)
      throw new AppException(
        "PUSH_NOT_ENABLED",
        409,
        "Turn on notifications in the app first, so we can tell you when the crowd is low.",
      );
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      // Expired requests are closed first, so they never block a new one or count against the limit.
      await this.closeExpired(tx, now, userId);
      const open = await tx
        .select({ templeId: crowdWatches.templeId })
        .from(crowdWatches)
        .where(and(eq(crowdWatches.userId, userId), isNull(crowdWatches.notifiedAt)));
      if (open.some((o) => o.templeId === templeId)) return;
      if (open.length >= MAX_CROWD_WATCHES)
        throw new AppException(
          "CROWD_WATCH_LIMIT",
          409,
          `You can be notified for up to ${MAX_CROWD_WATCHES} temples at a time.`,
        );
      await tx
        .insert(crowdWatches)
        .values({ userId, templeId, createdAt: now, expiresAt: istDayEnd(istToday(now)) })
        .onConflictDoNothing();
    });
    const item = (await this.list(userId)).items.find((w) => w.templeSlug === templeSlug);
    if (!item) throw new AppException("NOT_FOUND", 404, "Temple not found");
    return item;
  }

  async unwatch(userId: string, templeSlug: string): Promise<void> {
    const templeId = await this.resolver.idOf(templeSlug);
    await this.db
      .delete(crowdWatches)
      .where(
        and(
          eq(crowdWatches.userId, userId),
          eq(crowdWatches.templeId, templeId),
          isNull(crowdWatches.notifiedAt),
        ),
      );
  }

  /** Worker: tells everyone waiting at temples whose crowd is now low. Returns temples notified. */
  async sweep(): Promise<number> {
    const now = this.clock.now();
    await this.closeExpired(this.db, now);
    const waiting = await this.db
      .selectDistinct({ templeId: crowdWatches.templeId, slug: temples.slug, name: temples.name })
      .from(crowdWatches)
      .innerJoin(temples, eq(temples.id, crowdWatches.templeId))
      .where(and(isNull(crowdWatches.notifiedAt), gt(crowdWatches.expiresAt, now)));
    let n = 0;
    for (const t of waiting) {
      const brief = await this.outlook.brief(t.templeId);
      const reading = brief.now;
      if (reading.level !== "LOW" || reading.freshness !== "FRESH" || !REPORTED.has(reading.source)) continue;
      const names = { en: t.name, ...(await this.names(t.slug)) };
      const sent = await this.db.transaction(async (tx) => {
        // Claimed with one UPDATE, so two workers never notify the same request twice.
        const claimed = await tx
          .update(crowdWatches)
          .set({ notifiedAt: now })
          .where(
            and(
              eq(crowdWatches.templeId, t.templeId),
              isNull(crowdWatches.notifiedAt),
              gt(crowdWatches.expiresAt, now),
            ),
          )
          .returning({ userId: crowdWatches.userId });
        if (!claimed.length) return false;
        const payload: CrowdLowPayload = {
          templeSlug: t.slug,
          templeNames: names,
          userIds: claimed.map((c) => c.userId),
          source: reading.source,
          waitMin: reading.wait?.min ?? null,
          waitMax: reading.wait?.max ?? null,
          demo: brief.demo || reading.source === "SIMULATED",
        };
        await this.outbox.enqueue(tx, {
          eventType: CROWD_LOW_EVENT,
          aggregateType: "temple",
          aggregateId: t.templeId,
          templeId: t.templeId,
          payload,
        });
        return true;
      });
      if (sent) n++;
    }
    return n;
  }

  async exportForUser(userId: string) {
    const rows = await this.db
      .select({ slug: temples.slug, createdAt: crowdWatches.createdAt, expiresAt: crowdWatches.expiresAt })
      .from(crowdWatches)
      .innerJoin(temples, eq(temples.id, crowdWatches.templeId))
      .where(and(eq(crowdWatches.userId, userId), isNull(crowdWatches.notifiedAt)));
    return rows.map((r) => ({
      templeSlug: r.slug,
      createdAt: r.createdAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
    }));
  }

  /** Account deletion (DPDP): every request of this account goes, sent or not. */
  async removeAllForUser(tx: Tx, userId: string): Promise<number> {
    const r = await tx
      .delete(crowdWatches)
      .where(eq(crowdWatches.userId, userId))
      .returning({ id: crowdWatches.id });
    return r.length;
  }

  /** Expired requests are deleted (sent ones are kept a week for troubleshooting, then deleted). */
  private async closeExpired(db: Tx | Database, now: Date, userId?: string): Promise<void> {
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    const stale = or(
      and(isNull(crowdWatches.notifiedAt), lte(crowdWatches.expiresAt, now)),
      lt(crowdWatches.notifiedAt, weekAgo),
    ) as SQL;
    await db.delete(crowdWatches).where(userId ? and(eq(crowdWatches.userId, userId), stale) : stale);
  }

  private async names(slug: string): Promise<CrowdLowPayload["templeNames"]> {
    try {
      const texts = (await this.catalog.profile(slug, "en")).content.texts;
      return Object.fromEntries(
        (["en", "hi", "ta", "te"] as const).flatMap((l) => (texts[l]?.name ? [[l, texts[l]!.name]] : [])),
      );
    } catch {
      return {};
    }
  }
}
