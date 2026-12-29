import { expect, it, vi } from "vitest";
import { BookingLane } from "./booking-lane.js";
const client = { destroyed: false };
const ok = async () => ({ body: 1, replayed: false, status: 201 });
const retry = () => {};
it("bounds a burst, serves admitted users FIFO and keeps confirmations independent", async () => {
  const lane = new BookingLane<number>(2, 48);
  const gate = deferred();
  const order: number[] = [];
  const busy = vi.fn();
  const requests = Array.from({ length: 5000 }, (_, i) =>
    lane.run(
      String(i),
      "k",
      {},
      async () => {
        order.push(i);
        await gate.promise;
        return ok();
      },
      client,
      busy,
    ),
  );
  const results = Promise.allSettled(requests);
  await new BookingLane<number>(2, 48).run("0", "k", {}, ok, client, retry);
  expect(order).toEqual([0, 1]);
  gate.resolve();
  const settled = await results;
  expect(order).toEqual(Array.from({ length: 50 }, (_, i) => i));
  expect(busy).toHaveBeenCalledTimes(4950);
  expect(settled.slice(50).every((x) => x.status === "rejected" && x.reason.status === 503)).toBe(true);
});
it("shares exact retries only, limits parallel keys and recovers from failure", async () => {
  const lane = new BookingLane<number>(1, 4);
  const work = vi.fn(ok);
  const run = (u: string, k: string, v = 1) => lane.run(u, k, { v }, work, client, retry);
  const first = run("a", "k");
  const copy = run("a", "k");
  const changed = run("a", "k", 2);
  await expect(run("a", "other")).rejects.toMatchObject({ status: 429 });
  await run("b", "k");
  expect((await first).replayed).toBe(false);
  expect((await copy).replayed).toBe(true);
  await changed;
  expect(work).toHaveBeenCalledTimes(3);
  await expect(
    lane.run(
      "a",
      "k",
      {},
      async () => {
        throw Error("failure");
      },
      client,
      retry,
    ),
  ).rejects.toThrow("failure");
  await run("a", "k");
  expect(work).toHaveBeenCalledTimes(4);
});
it("expires unstarted work and skips disconnected callers unless a retry remains", async () => {
  vi.useFakeTimers();
  try {
    const lane = new BookingLane<number>(1, 2);
    const gate = deferred();
    const first = lane.run(
      "a",
      "k",
      {},
      async () => {
        await gate.promise;
        return ok();
      },
      client,
      retry,
    );
    const work = vi.fn(ok);
    const run = (u: string, destroyed: boolean) => lane.run(u, "k", {}, work, { destroyed }, retry);
    const timeout = expect(run("b", false)).rejects.toMatchObject({ status: 503 });
    await vi.advanceTimersByTimeAsync(5001);
    await timeout;
    const gone = expect(run("c", true)).rejects.toMatchObject({ status: 503 });
    const pending = run("d", true);
    const follower = run("d", false);
    gate.resolve();
    await Promise.all([first, gone, pending, follower]);
    expect(work).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
