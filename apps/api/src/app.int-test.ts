import type { INestApplication } from "@nestjs/common";
import { HealthLive, HealthReady, ProblemDetails } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.factory.js";
import { runMigrations } from "./db/migrate.js";

const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/mds_test";
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

describe("API foundation (real PostgreSQL + PostGIS + cache)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.REDIS_URL = REDIS_URL;
    process.env.NODE_ENV = "test";
    process.env.LOG_LEVEL = "silent";
    process.env.AUTH_SECRET ??= "test-secret-test-secret-test-secret-0001";
    process.env.EMAIL_TRANSPORT = "capture";
    await runMigrations(DATABASE_URL);
    app = await createApp({ silent: true });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it("applies the extension migration idempotently", async () => {
    await runMigrations(DATABASE_URL); // second run must be a no-op
    const sql = postgres(DATABASE_URL, { max: 1 });
    const rows = await sql<{ extname: string }[]>`select extname from pg_extension`;
    await sql.end();
    const names = rows.map((r) => r.extname);
    for (const ext of ["postgis", "pg_trgm", "unaccent", "btree_gist", "pgcrypto"]) {
      expect(names).toContain(ext);
    }
  });

  it("GET /v1/health/live returns a contract-valid body", async () => {
    const res = await request(app.getHttpServer()).get("/v1/health/live").expect(200);
    expect(HealthLive.parse(res.body).status).toBe("ok");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("GET /v1/health/ready reports database, PostGIS and cache up", async () => {
    const res = await request(app.getHttpServer()).get("/v1/health/ready").expect(200);
    const body = HealthReady.parse(res.body);
    expect(body).toMatchObject({ status: "ready", checks: { database: "up", postgis: "up", cache: "up" } });
  });

  it("propagates a caller-supplied request id", async () => {
    const res = await request(app.getHttpServer())
      .get("/v1/health/live")
      .set("x-request-id", "test-request-0001");
    expect(res.headers["x-request-id"]).toBe("test-request-0001");
  });

  it("unknown routes return RFC 9457 problem+json", async () => {
    const res = await request(app.getHttpServer()).get("/v1/does-not-exist").expect(404);
    expect(res.headers["content-type"]).toMatch(/application\/problem\+json/);
    const problem = ProblemDetails.parse(res.body);
    expect(problem.code).toBe("NOT_FOUND");
    expect(problem.instance).toBe("/v1/does-not-exist");
    expect(problem.traceId).toBeTruthy();
  });

  it("does not expose the x-powered-by header", async () => {
    const res = await request(app.getHttpServer()).get("/v1/health/live");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("readiness when the cache is unreachable", () => {
  it("returns 503 not_ready instead of hanging", async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.REDIS_URL = "redis://127.0.0.1:6390"; // nothing listens here
    const app = await createApp({ silent: true });
    await app.init();
    try {
      const res = await request(app.getHttpServer()).get("/v1/health/ready").expect(503);
      expect(HealthReady.parse(res.body)).toMatchObject({ status: "not_ready", checks: { cache: "down" } });
    } finally {
      await app.close();
      process.env.REDIS_URL = REDIS_URL;
    }
  });
});
