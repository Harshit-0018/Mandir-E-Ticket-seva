import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gte, sql } from "drizzle-orm";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { checkIns } from "../infra/schema.js";

/** Admission counts for crowd estimates and the operations dashboard (no personal data). */
@Injectable()
export class CheckInStatsService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /** People admitted since `since`, at one gate or (gateId null) at all gates. */
  async admittedSince(templeId: string, since: Date, gateId: string | null = null): Promise<number> {
    const [r] = await this.db
      .select({ n: sql<number>`coalesce(sum(${checkIns.admitted}), 0)::int` })
      .from(checkIns)
      .where(
        and(
          eq(checkIns.templeId, templeId),
          eq(checkIns.result, "VALID"),
          gte(checkIns.scannedAt, since),
          gateId ? eq(checkIns.gateId, gateId) : undefined,
        ),
      );
    return r?.n ?? 0;
  }
}
