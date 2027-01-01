import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import type { Env } from "../config/env.js";
import { pgErrorCode } from "../infra/database/transaction.js";
import { MIGRATIONS_DIR } from "./migrate.js";

// Do not print driver messages or connection strings to hosted logs.
export function preflightFailure(error: unknown): string {
  if (pgErrorCode(error) === "53000")
    return "Database preflight failed (53000). Check provider resource limits and Neon compute or transfer allowance before retrying.";
  return "Database preflight failed. Check connectivity, migrations and tenant role before retrying.";
}

export async function verifyHostedDatabase(env: Env): Promise<void> {
  const journal = JSON.parse(readFileSync(join(MIGRATIONS_DIR, "meta/_journal.json"), "utf8")) as {
    entries: { when: number }[];
  };
  const client = postgres(env.DATABASE_URL, {
    max: 1,
    connect_timeout: 10,
    prepare: false,
    onnotice: () => undefined,
  });
  try {
    await client.begin("read only", async (tx) => {
      await tx`set local statement_timeout = '10s'`;
      const rows = await tx`select created_at from drizzle.__drizzle_migrations order by created_at`;
      const applied = new Set(rows.map((row) => Number(row.created_at)));
      if (!journal.entries.length || journal.entries.some((entry) => !applied.has(entry.when)))
        throw new Error("Missing migrations");
      await tx`set local role mds_tenant`;
      const [role] = await tx`select not rolsuper and not rolbypassrls and not rolcanlogin as safe
        from pg_roles where rolname=current_user`;
      if (!role?.safe) throw new Error("Unsafe tenant role");
      const [policies] = await tx`select count(*)::int as total from pg_policy p
        join pg_class c on c.oid=p.polrelid
        where c.relnamespace='public'::regnamespace and p.polname='tenant_scope'
        and c.relrowsecurity and c.relforcerowsecurity`;
      if (!policies || policies.total < 32) throw new Error("Missing tenant policies");
      await tx`select id from public.temple_gates limit 0`;
    });
  } finally {
    await client.end({ timeout: 5 });
  }
}
