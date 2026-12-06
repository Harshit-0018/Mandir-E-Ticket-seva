import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import * as schema from "./schema/index.js";
import { DRIZZLE_ROOT, tenantContext } from "./tenant-context.js";
import { TenantScopeInterceptor } from "./tenant-scope.interceptor.js";

export const SQL_CLIENT = Symbol("SQL_CLIENT");
export const DRIZZLE = Symbol("DRIZZLE");
export { DRIZZLE_ROOT } from "./tenant-context.js";

export type Database = PostgresJsDatabase<typeof schema>;

@Global()
@Module({
  providers: [
    TenantScopeInterceptor,
    { provide: APP_INTERCEPTOR, useExisting: TenantScopeInterceptor },
    {
      provide: SQL_CLIENT,
      inject: [ENV],
      // postgres.js connects lazily on first query.
      useFactory: (env: Env): Sql =>
        postgres(env.DATABASE_URL, {
          max: env.DB_POOL_MAX,
          idle_timeout: 30,
          connect_timeout: 10,
          onnotice: () => undefined,
        }),
    },
    {
      provide: DRIZZLE_ROOT,
      inject: [SQL_CLIENT],
      useFactory: (sql: Sql): Database => drizzle(sql, { schema }),
    },
    {
      // Inside a temple-scoped request every query runs in that request's transaction, where row-level
      // security limits it to the temple (ADR-043). Elsewhere it is the pool. Nested `transaction()` calls
      // become savepoints.
      provide: DRIZZLE,
      inject: [DRIZZLE_ROOT],
      useFactory: (root: Database): Database =>
        new Proxy(root, {
          get(target, prop) {
            const ctx = tenantContext.getStore();
            const db = (ctx ? ctx.tx : target) as unknown as Record<PropertyKey, unknown>;
            const v = db[prop];
            return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(db) : v;
          },
        }),
    },
  ],
  exports: [SQL_CLIENT, DRIZZLE, DRIZZLE_ROOT, TenantScopeInterceptor],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(SQL_CLIENT) private readonly sql: Sql) {}

  async onApplicationShutdown(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }
}
