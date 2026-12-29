import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publicRefresh } from "./public-refresh";
describe("public refresh", () => {
  const page = Object.assign(new EventTarget(), { hidden: false });
  beforeEach(() => {
    page.hidden = false;
    vi.useFakeTimers();
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", new EventTarget());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("skips hidden forecasts, refreshes on return and ignores superseded results", async () => {
    const resolvers: Array<(n: number) => void> = [];
    const read = vi.fn(() => new Promise<number>((resolve) => resolvers.push(resolve)));
    const receive = vi.fn(),
      failed = vi.fn();
    const stop = publicRefresh(5000, read, receive, failed, true);
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(10000);
    expect(read).toHaveBeenCalledTimes(1);
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(60000);
    expect(read).toHaveBeenCalledTimes(1);
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    resolvers[1]!(2);
    resolvers[0]!(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(receive.mock.calls).toEqual([[2]]);
    expect(failed).not.toHaveBeenCalled();
    stop();
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(60000);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("keeps operational polling active while hidden and retries after errors", async () => {
    page.hidden = true;
    const read = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("ok");
    const receive = vi.fn(),
      failed = vi.fn();
    const stop = publicRefresh(60000, read, receive, failed);
    await vi.advanceTimersByTimeAsync(60000);
    expect(failed).toHaveBeenCalledOnce();
    expect(receive).toHaveBeenCalledWith("ok");
    stop();
  });
  it("aborts a stalled read and cancels on cleanup", async () => {
    const failed = vi.fn();
    const read = vi.fn(
      (signal: AbortSignal) =>
        new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new Error("abort")))),
    );
    const stop = publicRefresh(60000, read, vi.fn(), failed);
    await vi.advanceTimersByTimeAsync(30000);
    expect(failed).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event("online"));
    stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(read.mock.calls[1]![0].aborted).toBe(true);
    expect(failed).toHaveBeenCalledOnce();
  });
});
