// ADR-092. Hosted boot never provisions accounts or seeds the database.
import { parseEnv } from "../dist/config/env.js";
import { verifyHostedDatabase } from "../dist/db/hosted.js";

if (!process.env.APP_VERSION && process.env.RENDER_GIT_COMMIT)
  process.env.APP_VERSION = process.env.RENDER_GIT_COMMIT.slice(0, 12);

const env = parseEnv(process.env);
if (env.NODE_ENV !== "production") throw new Error("Hosted start requires NODE_ENV=production");
try {
  await verifyHostedDatabase(env);
} catch {
  console.error("Database preflight failed. Check connectivity, migrations and tenant role before retrying.");
  process.exit(1);
}
await import("../dist/main.js");
