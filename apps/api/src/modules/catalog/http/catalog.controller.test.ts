import { TempleSearchQuery } from "@mds/contracts";
import { describe, expect, it, vi } from "vitest";
import type { CatalogQueryService } from "../application/catalog-query.service.js";
import { CatalogController } from "./catalog.controller.js";

const query = TempleSearchQuery.parse({});
const empty = { items: [], total: 0, page: 1, pageSize: 20 };
function setup() {
  const search = vi.fn<CatalogQueryService["search"]>().mockResolvedValue(empty);
  return { search, controller: new CatalogController({ search } as unknown as CatalogQueryService) };
}
describe("public directory requests", () => {
  it("shares an outstanding query but never a completed read", async () => {
    const { controller, search } = setup();
    const a = controller.search(query),
      b = controller.search({ ...query });
    expect(search).toHaveBeenCalledTimes(1);
    expect(await Promise.all([a, b])).toEqual([empty, empty]);
    await controller.search(query);
    expect(search).toHaveBeenCalledTimes(2);
  });
  it("isolates pages, languages, terms and nearby searches", async () => {
    const { controller, search } = setup();
    const near = { ...query, near: "26,80" };
    await Promise.all(
      [
        query,
        { ...query, page: 2 },
        { ...query, locale: "hi" as const },
        { ...query, q: "shiva" },
        near,
        near,
      ].map((q) => controller.search(q)),
    );
    expect(search).toHaveBeenCalledTimes(6);
  });
  it("releases failed requests so a retry can succeed", async () => {
    const { controller, search } = setup();
    search.mockRejectedValueOnce(new Error("unavailable"));
    await expect(controller.search(query)).rejects.toThrow("unavailable");
    await expect(controller.search(query)).resolves.toEqual(empty);
  });
});
