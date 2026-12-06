import { AsyncLocalStorage } from "node:async_hooks";
import type { Tx } from "./transaction.js";

/**
 * Row-level security context (ADR-043). A temple-scoped request runs in one transaction whose
 * `app.temple_id` setting makes PostgreSQL hide and refuse other temples' rows, whatever the code asks for.
 * Everything the request does on the database goes through that transaction (see the `DRIZZLE` provider).
 */
export interface TenantContext {
  readonly templeId: string;
  readonly tx: Tx;
  /** Side effects that must only happen once the data is committed (e.g. live-update signals). */
  readonly afterCommit: (() => void)[];
}

/** The pool itself, never routed into a request's transaction. Only the tenant interceptor uses it. */
export const DRIZZLE_ROOT = Symbol("DRIZZLE_ROOT");

export const tenantContext = new AsyncLocalStorage<TenantContext>();

/** Runs `fn` now, or after the current temple-scoped transaction commits. */
export function afterCommit(fn: () => void): void {
  const ctx = tenantContext.getStore();
  if (ctx) ctx.afterCommit.push(fn);
  else fn();
}
