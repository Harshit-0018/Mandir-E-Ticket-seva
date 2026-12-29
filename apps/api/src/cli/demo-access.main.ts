/** Usage: DATABASE_URL=... node dist/cli/demo-access.main.js founder@example.com */
import { grantDemoAccess } from "./demo-access.js";

import { assertDemoSetupAllowed } from "../config/env.js";
assertDemoSetupAllowed(process.env);
const url = process.env.DATABASE_URL;
const email = process.argv[2];
if (!url || !email) {
  console.error("Usage: DATABASE_URL=... node dist/cli/demo-access.main.js <email>");
  process.exit(1);
}
try {
  const granted = await grantDemoAccess(url, email);
  console.warn(`Demo access setup completed (${granted.length} grants).`);
} catch {
  console.error("Demo access setup failed");
  process.exit(1);
}
