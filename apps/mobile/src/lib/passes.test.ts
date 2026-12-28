import { beforeEach, describe, it, vi, expect } from "vitest";
import { openPassSession, closePassSession } from "./pass-session";
import { cachePass, savedPass } from "./passes";
const { get, cache } = vi.hoisted(() => ({ get: vi.fn(), cache: new Map<string, unknown>() }));
vi.mock("./session", () => ({ api: { GET: get } }));
vi.mock("./storage", () => ({
  store: {
    removeGateLists: async () => {},
    remove: async (k: string) => {
      cache.delete(k);
    },
    getJson: async (k: string) => cache.get(k),
    setJson: async (k: string, v: unknown) => cache.set(k, v),
  },
}));
const ref = "DEMO123456";
const booking = { ref, status: "CONFIRMED", slot: { endsAt: "2099-01-01T00:00:00Z" } };
const pass = { demo: true, validUntil: booking.slot.endsAt };
const ok = (data: unknown) => ({ data, response: { status: 200 } });
describe("Visit pass cache", () => {
  beforeEach(async () => {
    openPassSession();
    get.mockReset();
    cache.clear();
    get.mockResolvedValueOnce(ok(booking)).mockResolvedValueOnce(ok(pass));
    await cachePass(ref);
  });
  it("does not restore a pass when a refresh finishes after sign-out or account switch", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    get
      .mockImplementationOnce(async () => {
        await pending;
        return ok(booking);
      })
      .mockResolvedValueOnce(ok(pass));
    const old = cachePass(ref);
    await closePassSession();
    expect(await savedPass(ref)).toBeNull();
    openPassSession();
    release();
    expect(await old).toBeNull();
    expect(await savedPass(ref)).toBeNull();
    expect(cache.has("mds.passes")).toBe(false);
  });
  it("keeps the saved pass during a temporary server outage", async () => {
    get.mockResolvedValueOnce(ok(booking)).mockResolvedValueOnce({ response: { status: 503 } });
    await expect(cachePass(ref)).rejects.toThrow();
    expect((await savedPass(ref))?.pass).toEqual(pass);
  });
  it.each([401, 403, 404, 410])("removes credentials when the booking returns %i", async (status) => {
    get.mockResolvedValueOnce({ response: { status } }).mockResolvedValueOnce(ok(pass));
    expect(await cachePass(ref)).toBeNull();
    expect(await savedPass(ref)).toBeNull();
  });
  it("never restores a cancelled ticket when the separate pass request fails", async () => {
    get
      .mockResolvedValueOnce(ok({ ...booking, status: "CANCELLED_BY_TEMPLE" }))
      .mockRejectedValueOnce(new Error("offline"));
    expect((await cachePass(ref))?.pass).toBeNull();
    expect(await savedPass(ref)).toBeNull();
  });
  it("forgets a revoked pass even if the booking is still visible", async () => {
    get.mockResolvedValueOnce(ok(booking)).mockResolvedValueOnce({ response: { status: 403 } });
    expect((await cachePass(ref))?.pass).toBeNull();
    expect((await savedPass(ref))?.pass).toBeNull();
  });
});
