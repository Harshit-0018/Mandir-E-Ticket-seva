/** Usage: DATABASE_URL=... node dist/cli/bootstrap-admin.main.js founder@example.com */
import { bootstrapPlatformAdmin } from "./bootstrap-admin.js";

const url = process.env.DATABASE_URL;
const email = process.argv[2];
if (!url || !email) {
  console.error("Usage: DATABASE_URL=... node dist/cli/bootstrap-admin.main.js <email>");
  process.exit(1);
}
try {
  const r = await bootstrapPlatformAdmin(url, email);
  console.warn(r.created ? "Platform administrator created" : "Platform administrator configured");
} catch {
  console.error("Administrator setup failed");
  process.exit(1);
}
