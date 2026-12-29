import { expect, it, vi } from "vitest";
import { requestOutlook } from "./outlook-request";
const get = vi.hoisted(() => vi.fn());
vi.mock("./session", () => ({ api: { GET: get } }));
it("shares pending card and detail requests but never caches completed or failed reports", async () => {
  get.mockResolvedValue({ data: { now: {} } });
  await Promise.all([requestOutlook("a"), requestOutlook("a"), requestOutlook("b")]);
  expect(get).toHaveBeenCalledTimes(2);
  get.mockRejectedValueOnce(new Error("offline"));
  await expect(requestOutlook("a")).rejects.toThrow("offline");
  await requestOutlook("a");
  expect(get).toHaveBeenCalledTimes(4);
});
