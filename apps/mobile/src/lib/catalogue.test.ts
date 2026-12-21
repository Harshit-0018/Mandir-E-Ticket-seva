import { expect, it, vi } from "vitest";
import { cataloguePages } from "./catalogue";
const get = vi.hoisted(() => vi.fn());
vi.mock("./session", () => ({ api: { GET: get } }));

it.each([51, 101, 103])("keeps filters beyond page one for %i listings", async (total) => {
  get.mockReset().mockImplementation((_path, { params: { query } }) => {
    expect(query).toMatchObject({ locale: "hi", q: "mandir", deity: "Shiva", pageSize: 50 });
    const offset = (query.page - 1) * 50;
    return {
      data: {
        total,
        pageSize: 50,
        items: Array.from({ length: Math.min(50, total - offset) }, (_, i) => ({ slug: String(offset + i) })),
      },
    };
  });
  const rows = await cataloguePages("hi", () => true, { q: "mandir", deity: "Shiva" });
  expect(rows).toHaveLength(total);
  expect(rows.at(-1)?.slug).toBe(String(total - 1));
  expect(get).toHaveBeenCalledTimes(Math.ceil(total / 50));
});
it("never returns a partial result when the next page fails", async () => {
  get
    .mockReset()
    .mockResolvedValueOnce({ data: { items: [{ slug: "a" }], total: 51, pageSize: 50 } })
    .mockResolvedValueOnce({});
  await expect(cataloguePages("en", () => true, {})).rejects.toThrow();
});
