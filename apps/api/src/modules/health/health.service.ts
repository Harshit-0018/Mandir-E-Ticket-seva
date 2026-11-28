import { Inject, Injectable } from "@nestjs/common";
import type { HealthLive, HealthReady } from "@mds/contracts";
import type { Redis } from "ioredis";
import type { Sql } from "postgres";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { CACHE_CLIENT } from "../../infra/cache/cache.module.js";
import { SQL_CLIENT } from "../../infra/database/database.module.js";

type Status = "up" | "down";

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

@Injectable()
export class HealthService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(SQL_CLIENT) private readonly sql: Sql,
    @Inject(CACHE_CLIENT) private readonly redis: Redis,
  ) {}

  live(): HealthLive {
    return {
      status: "ok",
      service: "mds-api",
      version: this.env.APP_VERSION,
      time: new Date().toISOString(),
    };
  }

  async ready(): Promise<HealthReady> {
    const [database, postgis, cache] = await Promise.all([
      this.checkDb(),
      this.checkPostgis(),
      this.checkCache(),
    ]);
    const allUp = database === "up" && postgis === "up" && cache === "up";
    return {
      status: allUp ? "ready" : "not_ready",
      checks: { database, postgis, cache },
      time: new Date().toISOString(),
    };
  }

  private async checkDb(): Promise<Status> {
    try {
      await withTimeout(this.sql`select 1`, 2000);
      return "up";
    } catch {
      return "down";
    }
  }

  private async checkPostgis(): Promise<Status> {
    try {
      const rows = await withTimeout(this.sql`select postgis_version() as v`, 2000);
      return rows.length === 1 ? "up" : "down";
    } catch {
      return "down";
    }
  }

  private async checkCache(): Promise<Status> {
    try {
      if (this.redis.status === "wait" || this.redis.status === "end") {
        await withTimeout(this.redis.connect(), 2000);
      }
      const pong = await withTimeout(this.redis.ping(), 2000);
      return pong === "PONG" ? "up" : "down";
    } catch {
      return "down";
    }
  }
}
