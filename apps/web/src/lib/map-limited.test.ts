import { expect, it } from "vitest";
import { mapLimited } from "./map-limited";
it("keeps 18 homepage outlooks ordered with at most four in flight", async () => {
  const ids = Array.from({ length: 18 }, (_, i) => i);
  let active = 0,
    peak = 0;
  const results = await mapLimited(ids, 4, async (i) => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setTimeout(r, i % 2 ? 1 : 6));
    active--;
    return i;
  });
  expect(results).toEqual(ids);
  expect(peak).toBe(4);
  expect(await mapLimited([], 4, async () => 1)).toEqual([]);
});
