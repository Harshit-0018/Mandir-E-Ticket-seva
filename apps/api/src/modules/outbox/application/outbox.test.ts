import type { Env } from "../../../config/env.js";
import type { Monitoring } from "../../../infra/monitoring/monitoring.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { idleDelay, OutboxWorker } from "./outbox-worker.js";
import { describe, expect, it, vi } from "vitest";
import { backoffMs, MAX_ATTEMPTS, OutboxWriter, type OutboxDispatcher } from "./outbox.js";

describe("outbox backoff", () => {
  it("doubles from 5 seconds and caps at one hour", () => {
    expect(backoffMs(1)).toBe(5_000);
    expect(backoffMs(2)).toBe(10_000);
    expect(backoffMs(5)).toBe(80_000);
    expect(backoffMs(30)).toBe(3_600_000);
  });

  it("gives up after a bounded number of attempts", () => {
    expect(MAX_ATTEMPTS).toBeGreaterThanOrEqual(5);
  });
});

it("backs off idle polling without going past ten seconds for the hosted interval", () => {
  expect([1, 2, 3, 4].map((n) => idleDelay(5000, n))).toEqual([5000, 10000, 10000, 10000]);
});

it("wakes an idle worker, coalesces hints and retries after a late commit", async () => {
  vi.useFakeTimers();
  const writer = new OutboxWriter();
  const runOnce = vi.fn().mockResolvedValue(0);
  const worker = new OutboxWorker(
    writer,
    { runOnce } as unknown as OutboxDispatcher,
    { OUTBOX_POLL_MS: 5000 } as Env,
    { beat: async () => {} } as unknown as Monitoring,
  );
  const tx = {
    insert: () => ({ values: () => ({ returning: async () => [{ id: "test" }] }) }),
  } as unknown as Tx;
  try {
    expect(idleDelay(200, 30)).toBe(200);
    worker.start();
    await vi.advanceTimersByTimeAsync(5100);
    expect(runOnce).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 3; i++)
      await writer.enqueue(tx, {
        eventType: "test",
        aggregateType: "test",
        aggregateId: "test",
        payload: {},
      });
    await vi.advanceTimersByTimeAsync(50);
    expect(runOnce).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(150);
    expect(runOnce).toHaveBeenCalledTimes(4);
    await worker.stop();
    let asleep = true;
    worker.start({
      poll: async () => !asleep,
      wake: () => {
        asleep = false;
      },
    });
    await vi.advanceTimersByTimeAsync(60000);
    expect(runOnce).toHaveBeenCalledTimes(4);
    await writer.enqueue(tx, { eventType: "test", aggregateType: "test", aggregateId: "wake", payload: {} });
    await vi.advanceTimersByTimeAsync(50);
    expect(runOnce).toHaveBeenCalledTimes(5);
  } finally {
    await worker.stop();
    vi.useRealTimers();
  }
});
