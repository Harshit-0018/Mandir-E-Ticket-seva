import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// Integration tests run against a real PostgreSQL + PostGIS and Valkey/Redis.
export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: {
    include: ["src/**/*.int-test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
