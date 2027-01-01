import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { IdleWindow, reviewEnabled } from "./review-idle.js";
import type { Env } from "../../../config/env.js";
const minute = 60000;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
it("only enables the in-process staging worker", () => {
  const env = {
    NODE_ENV: "production",
    DEPLOYMENT_STAGE: "staging",
    REVIEW_IDLE: true,
    RUN_OUTBOX_WORKER: true,
  } as Env;
  expect(reviewEnabled(env)).toBe(true);
  expect(reviewEnabled({ ...env, DEPLOYMENT_STAGE: "production" })).toBe(false);
  expect(reviewEnabled({ ...env, DEPLOYMENT_STAGE: undefined })).toBe(false);
  expect(reviewEnabled({ ...env, REVIEW_IDLE: false })).toBe(false);
  expect(reviewEnabled({ ...env, RUN_OUTBOX_WORKER: false })).toBe(false);
});
it("leaves a long uninterrupted gap and reopens for maintenance and visitors", async () => {
  const probe = vi.fn(async () => true);
  const transition = vi.fn();
  const window = new IdleWindow(probe, vi.fn(), transition);
  let polls = 0;
  for (let tick = 0; tick < 360; tick++) {
    if (await window.poll()) polls++;
    vi.advanceTimersByTime(10000);
  }
  expect(polls).toBe(18);
  expect(probe).toHaveBeenCalledOnce();
  expect(window.paused()).toBe(true);
  expect(await window.poll()).toBe(true);
  vi.advanceTimersByTime(6 * minute);
  expect(await window.poll()).toBe(false);
  window.wake();
  window.wake();
  expect(transition.mock.calls).toEqual([[true], [false], [true], [false]]);
  expect(window.paused()).toBe(false);
  expect(await window.poll()).toBe(true);
});
it("never pauses on a failed check, busy snapshot or activity racing the check", async () => {
  const warn = vi.fn();
  const probe = vi
    .fn(async () => true)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(false);
  const window = new IdleWindow(probe, warn);
  for (let i = 0; i < 2; i++) {
    vi.advanceTimersByTime(3 * minute);
    expect(await window.poll()).toBe(true);
  }
  expect(warn).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(3 * minute);
  const check = window.poll();
  window.wake();
  expect(await check).toBe(true);
});
it("warns on sustained worker activity without pretending to measure Neon usage", async () => {
  const warn = vi.fn();
  const window = new IdleWindow(async () => false, warn);
  for (let i = 0; i < 490; i++) {
    vi.advanceTimersByTime(minute);
    await window.poll();
  }
  expect(warn).toHaveBeenCalledOnce();
});
