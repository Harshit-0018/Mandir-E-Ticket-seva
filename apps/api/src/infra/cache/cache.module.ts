import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";

/** Valkey (Redis-protocol) client. Cache/queues only — never a source of truth (ADR-009). */
export const CACHE_CLIENT = Symbol("CACHE_CLIENT");

/** Connect timeout for every cache connection. */
export const REDIS_CONNECT_TIMEOUT_MS = 10_000;

/**
 * Connection options shared by every cache client. IPv4 only: free hosts (Render) have no outbound IPv6, and a
 * hosted cache's name can resolve to an IPv6 address first, which then never connects (ETIMEDOUT).
 */
export const REDIS_NET = { connectTimeout: REDIS_CONNECT_TIMEOUT_MS, family: 4 } as const;

@Global()
@Module({
  providers: [
    {
      provide: CACHE_CLIENT,
      inject: [ENV],
      useFactory: (env: Env): Redis => {
        const redis = new Redis(env.REDIS_URL, {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          ...REDIS_NET,
        });
        // Report connection problems once per kind instead of as unhandled error events.
        let last = "";
        redis.on("error", (e: Error) => {
          if (e.message !== last) new Logger("Cache").warn(`Cache connection problem: ${e.message}`);
          last = e.message;
        });
        redis.on("ready", () => (last = ""));
        return redis;
      },
    },
  ],
  exports: [CACHE_CLIENT],
})
export class CacheModule implements OnApplicationShutdown {
  constructor(@Inject(CACHE_CLIENT) private readonly redis: Redis) {}

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
