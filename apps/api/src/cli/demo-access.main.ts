/** Usage: DATABASE_URL=... node dist/cli/demo-access.main.js founder@example.com */
import { grantDemoAccess } from "./demo-access.js";

const url = process.env.DATABASE_URL;
const email = process.argv[2];
if (!url || !email) {
  console.error("Usage: DATABASE_URL=... node dist/cli/demo-access.main.js <email>");
  process.exit(1);
}
try {
  const granted = await grantDemoAccess(url, email);
  console.warn(
    granted.length
      ? `Temple admin of demo temples for ${email}: ${granted.join(", ")}`
      : `${email} already administers every demo temple (or none exist yet).`,
  );
} catch (err) {
  console.error(err);
  process.exit(1);
}
