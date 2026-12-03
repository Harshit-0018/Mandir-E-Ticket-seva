/**
 * Prints a new pass-signing key for the environment (store it in your secrets manager, never in git):
 *   pnpm --filter @mds/api ticket:keygen
 */
import { randomBytes } from "node:crypto";

const seed = randomBytes(32).toString("base64url");
const kid = `k${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex")}`;
process.stdout.write(`TICKET_KEY_ID=${kid}\nTICKET_SIGNING_KEY=${seed}\n`);
