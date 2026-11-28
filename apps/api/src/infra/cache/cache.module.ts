import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";

/** Valkey (Redis-protocol) client. Cache/queues only — never a source of truth (ADR-009). */
export const CACHE_CLIENT = Symbol("CACHE_CLIENT");

@Global()
@Module({
  providers: [
    {
      provide: CACHE_CLIENT,
      inject: [ENV],
      useFactory: (env: Env): Redis =>
        new Redis(env.REDIS_URL, {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          connectTimeout: 2000,
        }),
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
