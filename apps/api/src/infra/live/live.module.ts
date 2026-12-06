import { afterCommit, tenantContext } from "../database/tenant-context.js";
import { EventEmitter } from "node:events";
import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import type { LiveEventType } from "@mds/contracts";
import { Redis } from "ioredis";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { REDIS_NET } from "../cache/cache.module.js";

const CHANNEL = "mds:live";

export interface LiveSignal {
  templeId: string;
  type: LiveEventType;
}

/**
 * "Something changed at this temple" signals for SSE streams (ADR-010). Signals carry no data: subscribers
 * re-read the current state from Postgres, so a lost signal only delays an update until the next one or the
 * client's reconnect. Signals cross API instances and the worker through Valkey pub/sub; if Valkey is down,
 * they still reach subscribers in this process.
 */
@Injectable()
export class LiveBus implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger(LiveBus.name);
  private readonly local = new EventEmitter();
  private pub?: Redis;
  private sub?: Redis;
  private readonly instance = Math.random().toString(36).slice(2);

  constructor(@Inject(ENV) private readonly env: Env) {
    this.local.setMaxListeners(0);
  }

  onModuleInit(): void {
    const opts = {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      ...REDIS_NET,
    } as const;
    this.pub = new Redis(this.env.REDIS_URL, { ...opts, enableOfflineQueue: false });
    this.sub = new Redis(this.env.REDIS_URL, opts);
    this.pub.on("error", () => undefined);
    this.sub.on("error", () => undefined);
    this.sub.on("message", (_channel: string, raw: string) => {
      try {
        const m = JSON.parse(raw) as LiveSignal & { from: string };
        if (m.from !== this.instance) this.local.emit(m.templeId, m.type);
      } catch {
        /* ignore malformed messages */
      }
    });
    void this.sub
      .connect()
      .then(() => this.sub!.subscribe(CHANNEL))
      .catch((e: unknown) => this.log.warn(`Live updates limited to this process: ${String(e)}`));
    void this.pub.connect().catch(() => undefined);
  }

  onApplicationShutdown(): void {
    this.pub?.disconnect();
    this.sub?.disconnect();
  }

  /** Call after the change has committed. Never throws. */
  publish(s: LiveSignal): void {
    // Inside a temple-scoped request, signal only once the change is committed and visible (ADR-043).
    if (tenantContext.getStore()) return afterCommit(() => this.publish(s));
    this.local.emit(s.templeId, s.type);
    if (this.pub?.status === "ready") {
      this.pub.publish(CHANNEL, JSON.stringify({ ...s, from: this.instance })).catch(() => undefined);
    }
  }

  /** Returns an unsubscribe function. */
  subscribe(templeId: string, fn: (type: LiveEventType) => void): () => void {
    this.local.on(templeId, fn);
    return () => this.local.off(templeId, fn);
  }
}

@Global()
@Module({ providers: [LiveBus], exports: [LiveBus] })
export class LiveModule {}
