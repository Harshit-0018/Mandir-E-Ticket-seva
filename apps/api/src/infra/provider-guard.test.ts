import { afterEach, expect, it, vi } from "vitest";
import { ProviderGuard } from "./provider-guard.js";
afterEach(() => {
  vi.useRealTimers();
});
it("honours rate-limit cooldown, isolates providers and allows one recovery probe", async () => {
  vi.useFakeTimers();
  const guard = new ProviderGuard();
  const send = vi.fn(async () => new Response(null, { status: 200 }));
  await expect(
    guard.request(async () => new Response(null, { status: 429, headers: { "retry-after": "60" } })),
  ).rejects.toMatchObject({ retryAfterMs: 60000 });
  await expect(guard.request(send)).rejects.toThrow("cooling down");
  expect(send).not.toHaveBeenCalled();
  await new ProviderGuard().request(send);
  vi.advanceTimersByTime(60001);
  const first = guard.request(send);
  await expect(guard.request(send)).rejects.toThrow("cooling down");
  await first;
  await guard.request(send);
  expect(send).toHaveBeenCalledTimes(3);
});
it("opens after three transport errors and reopens on an unsuccessful probe", async () => {
  vi.useFakeTimers();
  const guard = new ProviderGuard();
  const send = vi.fn(async () => {
    throw new Error("offline");
  });
  for (let i = 0; i < 3; i++) await expect(guard.request(send)).rejects.toThrow("offline");
  await expect(guard.request(send)).rejects.toThrow("cooling down");
  vi.advanceTimersByTime(30001);
  await expect(guard.request(send)).rejects.toThrow("offline");
  await expect(guard.request(send)).rejects.toThrow("cooling down");
  expect(send).toHaveBeenCalledTimes(4);
});
