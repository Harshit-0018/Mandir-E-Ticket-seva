import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
  type NestInterceptor,
} from "@nestjs/common";
import { sql } from "drizzle-orm";
import { from, lastValueFrom, type Observable } from "rxjs";
import type { AppRequest } from "../../common/auth/principal.js";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import type { Database } from "./database.module.js";
import { DRIZZLE_ROOT, type TenantContext, tenantContext } from "./tenant-context.js";

/**
 * Wraps every temple-scoped request (one that passed the temple permission guard) in a transaction with
 * `app.temple_id` set, so PostgreSQL row-level security confines it to that temple (ADR-043). Requests
 * without a temple scope (public pages, devotees, platform staff, workers) are untouched.
 */
@Injectable()
export class TenantScopeInterceptor implements NestInterceptor {
  private readonly log = new Logger(TenantScopeInterceptor.name);
  private roleReady: Promise<boolean> | null = null;

  constructor(
    @Inject(DRIZZLE_ROOT) private readonly root: Database,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Whether the plain `mds_tenant` role exists and we may switch to it (migration 0014). */
  active(): Promise<boolean> {
    this.roleReady ??= this.root
      .execute<{ ok: boolean }>(
        sql`select exists (select 1 from pg_roles where rolname = 'mds_tenant')
                   and pg_has_role(current_user, 'mds_tenant', 'MEMBER') as ok`,
      )
      .then((r) => {
        const ok = Boolean(r[0]?.ok);
        if (!ok) this.log.warn("Row-level security inactive: role mds_tenant is missing (see ADR-043)");
        return ok;
      })
      .catch(() => {
        this.roleReady = null; // retry on the next request
        return false;
      });
    return this.roleReady;
  }

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== "http") return next.handle();
    const scope = ctx.switchToHttp().getRequest<AppRequest>().templeScope;
    if (!scope) return next.handle();
    return from(this.run(scope.templeId, () => lastValueFrom(next.handle(), { defaultValue: undefined })));
  }

  /** Runs `fn` confined to one temple. Exposed for workers and tests that act for a temple. */
  async run<T>(templeId: string, fn: () => Promise<T>): Promise<T> {
    const done: TenantContext["afterCommit"] = [];
    // Never acquire a second pool connection inside a transaction or run without RLS.
    const started = performance.now();
    const result = await this.root
      .transaction(async (tx) => {
        await tx.execute(sql`set local role mds_tenant`);
        await tx.execute(sql`select set_config('app.temple_id', ${templeId}, true),
        set_config('statement_timeout', ${String(this.env.DB_TENANT_STATEMENT_MS)}, true),
        set_config('lock_timeout', ${String(this.env.DB_TENANT_LOCK_MS)}, true)`);
        return tenantContext.run({ templeId, tx, afterCommit: done }, fn);
      })
      .finally(() => {
        const elapsed = Math.round(performance.now() - started);
        if (elapsed >= this.env.DB_SLOW_SCOPE_MS)
          this.log.warn(`Slow temple transaction including pool wait (${elapsed} ms)`);
      });
    for (const f of done) {
      try {
        f();
      } catch {
        // A failed signal must never turn a committed request into an error.
      }
    }
    return result;
  }
}
