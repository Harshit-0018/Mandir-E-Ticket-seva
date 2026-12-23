import { Inject, Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { temples } from "../../tenancy/infra/schema.js";

/** Public routes address temples by slug; only published (ACTIVE) temples exist publicly. */
@Injectable()
export class PublicTempleResolver {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async idOf(slug: string): Promise<string> {
    const [t] = await this.db
      .select({ id: temples.id })
      .from(temples)
      .where(and(eq(temples.slug, slug), eq(temples.directoryVisible, true), eq(temples.status, "ACTIVE")));
    if (!t) throw new AppException("NOT_FOUND", 404, "Temple not found");
    return t.id;
  }
}
