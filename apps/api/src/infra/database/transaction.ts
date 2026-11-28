import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { PgTransaction } from "drizzle-orm/pg-core";
import type { PostgresJsQueryResultHKT } from "drizzle-orm/postgres-js";
import type * as schema from "./schema/index.js";

/** A Drizzle transaction handle. Use cases pass it to audit/outbox writers so all writes commit together. */
export type Tx = PgTransaction<
  PostgresJsQueryResultHKT,
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;

/** Postgres error helpers (postgres.js errors expose `code` and `constraint_name`). */
export function pgErrorCode(err: unknown): string | undefined {
  const e = (err as { cause?: unknown })?.cause ?? err;
  return typeof e === "object" && e !== null && "code" in e
    ? String((e as { code: unknown }).code)
    : undefined;
}

export function pgConstraint(err: unknown): string | undefined {
  const e = (err as { cause?: unknown })?.cause ?? err;
  return typeof e === "object" && e !== null && "constraint_name" in e
    ? String((e as { constraint_name: unknown }).constraint_name)
    : undefined;
}

export const PG_UNIQUE_VIOLATION = "23505";
export const PG_CHECK_VIOLATION = "23514";
