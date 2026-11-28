/**
 * Emits the OpenAPI 3.x document to apps/api/openapi.json without serving traffic.
 * The document is the input for @mds/api-client generation.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildOpenApiDocument, createApp } from "../app.factory.js";

process.env.DATABASE_URL ??= "postgres://openapi:openapi@localhost:5432/openapi";
process.env.REDIS_URL ??= "redis://localhost:6379";
// Placeholders only: the app is constructed to read route metadata and never serves requests.
process.env.AUTH_SECRET ??= "openapi-emission-only-not-a-real-secret-000";
process.env.EMAIL_TRANSPORT = "log";
process.env.NODE_ENV = "development";
process.env.OPENAPI_UI = "false";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "openapi.json");
const app = await createApp({ silent: true });
const doc = buildOpenApiDocument(app);
writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
await app.close();
console.warn(`OpenAPI written to ${out}`);
