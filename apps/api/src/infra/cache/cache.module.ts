import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";

/** Valkey (Redis-protocol) client. Cache/queues only — never a source of truth (ADR-009). */
export const CACHE_CLIENT = Symbol("CACHE_CLIENT");

/** Connect timeout for every cache connection. */
export const REDIS_CONNECT_TIMEOUT_MS = 10_000;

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
          // A hosted cache over TLS from a small free server can take several seconds to connect (ADR-038).
          connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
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
