import { Inject, Injectable } from "@nestjs/common";
import type { AskNaradBody, SystemStatus } from "@mds/contracts";
import type { Redis } from "ioredis";
import { Clock } from "../../../common/clock.js";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { CACHE_CLIENT } from "../../../infra/cache/cache.module.js";
import { infer, keepLocal, type Interpretation } from "../domain/cloudflare.js";

type Stats = NonNullable<SystemStatus["naradAi"]>;
type Counter = keyof NonNullable<Stats["today"]>;
// A single UTC bucket shared by API instances. Count attempts even on timeout. No retries or paid provider.
export const reserve = `
local count=tonumber(redis.call('HGET',KEYS[1],'requests') or '0')
local recent=tonumber(redis.call('HGET',KEYS[1],ARGV[2]) or '0')
local cooldown=tonumber(redis.call('HGET',KEYS[1],'cooldown') or '0')
if count>=tonumber(ARGV[1]) or recent>=6 or cooldown>tonumber(ARGV[3]) then
 redis.call('HINCRBY',KEYS[1],'blocked',1)
 return 0
end
redis.call('HINCRBY',KEYS[1],'requests',1)
redis.call('HINCRBY',KEYS[1],ARGV[2],1)
redis.call('EXPIRE',KEYS[1],172800)
return 1`;

@Injectable()
export class AiService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CACHE_CLIENT) private readonly cache: Redis,
    @Inject(Clock) private readonly clock: Clock,
  ) {}
  get enabled() {
    return !!(this.env.NARAD_AI_FREE_ONLY && this.env.CLOUDFLARE_ACCOUNT_ID && this.env.CLOUDFLARE_AI_TOKEN);
  }
  private key(now: Date) {
    return "mds:narad:ai:v1:" + now.toISOString().slice(0, 10);
  }
  // The shared cache is lazy with offline queueing disabled. Never depend on a previous HTTP request.
  private async connect() {
    if (this.cache.status === "wait" || this.cache.status === "end") await this.cache.connect();
  }
  async status(): Promise<Stats> {
    const base = { enabled: this.enabled, limit: this.env.NARAD_AI_DAILY_LIMIT };
    try {
      await this.connect();
      const fields = await this.cache.hgetall(this.key(this.clock.now()));
      const count = (name: Counter) => Number(fields[name] ?? 0);
      return {
        ...base,
        today: {
          requests: count("requests"),
          accepted: count("accepted"),
          blocked: count("blocked"),
          private: count("private"),
          failures: count("failures"),
          rejected: count("rejected"),
          tokens: count("tokens"),
          metered: count("metered"),
        },
      };
    } catch {
      return { ...base, today: null };
    }
  }
  async interpret(body: AskNaradBody): Promise<Interpretation | null> {
    if (!body.allowAi || !this.enabled) return null;
    const now = this.clock.now(),
      key = this.key(now);
    try {
      await this.connect();
      if (keepLocal(body.question)) {
        await this.cache.multi().hincrby(key, "private", 1).expire(key, 172800).exec();
        return null;
      }
      const slot = await this.cache.eval(
        reserve,
        1,
        key,
        this.env.NARAD_AI_DAILY_LIMIT,
        "m" + Math.floor(now.getTime() / 60000),
        now.getTime(),
      );
      if (slot !== 1) return null;
      try {
        const { value, tokens } = await infer(this.env, body);
        const metrics = this.cache.multi().hincrby(key, value ? "accepted" : "rejected", 1);
        if (tokens !== undefined) metrics.hincrby(key, "tokens", tokens).hincrby(key, "metered", 1);
        await metrics.expire(key, 172800).exec();
        return value;
      } catch {
        await this.cache
          .multi()
          .hincrby(key, "failures", 1)
          .hset(key, "cooldown", now.getTime() + 60000)
          .expire(key, 172800)
          .exec();
        return null;
      }
    } catch {
      return null;
    }
  }
}
