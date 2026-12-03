import { Inject, Injectable } from "@nestjs/common";
import type { GateOptions } from "@mds/contracts";
import { and, asc, eq } from "drizzle-orm";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { templeGates } from "../infra/schema.js";

/** Read access to a temple's published entry gates, for other modules (ticketing). */
@Injectable()
export class TempleGatesService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async listActive(templeId: string): Promise<GateOptions> {
    const rows = await this.db
      .select({ id: templeGates.id, name: templeGates.name, accessible: templeGates.accessible })
      .from(templeGates)
      .where(and(eq(templeGates.templeId, templeId), eq(templeGates.active, true)))
      .orderBy(asc(templeGates.sortOrder), asc(templeGates.name));
    return { items: rows };
  }

  async isActiveGate(templeId: string, gateId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: templeGates.id })
      .from(templeGates)
      .where(
        and(eq(templeGates.id, gateId), eq(templeGates.templeId, templeId), eq(templeGates.active, true)),
      );
    return Boolean(row);
  }
}
