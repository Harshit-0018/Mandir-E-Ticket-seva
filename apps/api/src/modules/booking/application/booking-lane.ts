import { AppException } from "../../../common/app-exception.js";
import { requestHash } from "../domain/policy.js";
import type { IdempotentResult } from "./idempotency.service.js";

export function busy() {
  return new AppException(
    "SERVICE_UNAVAILABLE",
    503,
    "Booking temporarily busy",
    "Retry with the same Idempotency-Key.",
  );
}

// One instance per operation per API process. PostgreSQL still decides inventory and replays.
export class BookingLane<T> {
  private active = 0;
  private readonly waiting = new Set<() => void>();
  private readonly pending = new Map<
    string,
    { result: Promise<IdempotentResult<T>>; clients: Set<{ destroyed: boolean }> }
  >();
  private readonly users = new Map<string, number>();
  constructor(
    private readonly limit: number,
    private readonly backlog: number,
  ) {}
  private acquire(): Promise<void> {
    if (this.active < this.limit) {
      this.active++;
      return Promise.resolve();
    }
    if (this.waiting.size >= this.backlog) throw busy();
    return new Promise((resolve, reject) => {
      const start = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.waiting.delete(start);
        reject(busy());
      }, 5000);
      this.waiting.add(start);
    });
  }
  private async execute(work: () => Promise<IdempotentResult<T>>) {
    await this.acquire();
    try {
      return await work();
    } finally {
      const next = this.waiting.values().next().value;
      if (next) {
        this.waiting.delete(next);
        next();
      } else this.active--;
    }
  }
  async run(
    user: string,
    key: string,
    body: unknown,
    work: () => Promise<IdempotentResult<T>>,
    client: { destroyed: boolean },
    retry: () => void,
  ) {
    const id = JSON.stringify([user, key, requestHash(body)]);
    const prior = this.pending.get(id);
    try {
      if (prior) {
        prior.clients.add(client);
        return { ...(await prior.result), replayed: true };
      }
      const count = this.users.get(user) ?? 0;
      if (count >= 2) throw new AppException("RATE_LIMITED", 429, "Too many simultaneous booking attempts");
      this.users.set(user, count + 1);
      const clients = new Set([client]);
      const result = this.execute(() => {
        if ([...clients].every((c) => c.destroyed)) throw busy();
        return work();
      });
      this.pending.set(id, { result, clients });
      try {
        return await result;
      } finally {
        this.pending.delete(id);
        const remaining = (this.users.get(user) ?? 1) - 1;
        if (remaining) this.users.set(user, remaining);
        else this.users.delete(user);
      }
    } catch (error) {
      if (error instanceof AppException && (error.status === 503 || error.status === 429)) retry();
      throw error;
    }
  }
}
