import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import * as schema from "./schema/index.js";

export const SQL_CLIENT = Symbol("SQL_CLIENT");
export const DRIZZLE = Symbol("DRIZZLE");

export type Database = PostgresJsDatabase<typeof schema>;

@Global()
@Module({
  providers: [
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
      provide: DRIZZLE,
      inject: [SQL_CLIENT],
      useFactory: (sql: Sql): Database => drizzle(sql, { schema }),
    },
  ],
  exports: [SQL_CLIENT, DRIZZLE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(SQL_CLIENT) private readonly sql: Sql) {}

  async onApplicationShutdown(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }
}
