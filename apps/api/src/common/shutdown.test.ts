import { expect, it, vi } from "vitest";
import { Shutdown } from "./shutdown.js";

it("waits for every job exactly once and closes existing and late streams", async () => {
  const shutdown = new Shutdown();
  let release!: () => void;
  const stop = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  const other = vi.fn(async () => {});
  shutdown.register({ stop }, { stop: other });
  const close = vi.fn();
  shutdown.stream(close);
  const removed = vi.fn();
  shutdown.stream(removed)();
  const draining = shutdown.beforeApplicationShutdown();
  expect(shutdown.beforeApplicationShutdown()).toBe(draining);
  const finished = vi.fn();
  void draining.then(finished);
  shutdown.stream(close);
  await Promise.resolve();
  expect(close).toHaveBeenCalledTimes(2);
  expect(removed).not.toHaveBeenCalled();
  expect(stop).toHaveBeenCalledTimes(1);
  expect(other).toHaveBeenCalledTimes(1);
  expect(finished).not.toHaveBeenCalled();
  release();
  await draining;
  expect(finished).toHaveBeenCalledOnce();
});
