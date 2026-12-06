/**
 * Drizzle schema barrel. Each module owns its tables under modules/<name>/infra/schema.ts;
 * this file only aggregates them for the Drizzle client and drizzle-kit.
 */
export * from "../../../modules/identity/infra/schema.js";
export * from "../../../modules/tenancy/infra/schema.js";
export * from "../../../modules/audit/infra/schema.js";
export * from "../../../modules/outbox/infra/schema.js";
export * from "../../../modules/catalog/infra/schema.js";
export * from "../../../modules/scheduling/infra/schema.js";
export * from "../../../modules/booking/infra/schema.js";
export * from "../../../modules/passes/infra/schema.js";
export * from "../../../modules/ticketing/infra/schema.js";
export * from "../../../modules/crowd/infra/schema.js";
export * from "../../../modules/operations/infra/schema.js";
export * from "../../../modules/calendar/infra/schema.js";
export * from "../../../modules/notifications/infra/schema.js";
