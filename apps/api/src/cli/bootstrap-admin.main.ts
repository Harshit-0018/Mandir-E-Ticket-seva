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
  console.warn(`platform_admin granted to ${email} (user ${r.userId}${r.created ? ", created" : ""}).`);
} catch (err) {
  console.error(err);
  process.exit(1);
}
