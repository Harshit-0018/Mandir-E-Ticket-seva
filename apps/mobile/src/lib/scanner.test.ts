import { beforeEach, describe, expect, it, vi } from "vitest";
import { acknowledge, problems, queueAdmission, queued, sync, type QueuedAdmission } from "./scanner";

const { post, rows, save } = vi.hoisted(() => {
  const rows = new Map<string, string>();
  return {
    rows,
    post: vi.fn(),
    save: vi.fn(async (k: string, v: string) => {
      rows.set(k, v);
    }),
  };
});
vi.mock("./session", () => ({ api: { POST: post } }));
vi.mock("expo-secure-store", () => ({}));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => rows.get(k) ?? null,
    setItem: save,
  },
}));

const scan = (key: string): QueuedAdmission => ({
  key,
  templeId: "t1",
  code: key,
  ref: key,
  admit: 1,
  at: "2026-12-16T04:00:00Z",
});
const valid = { data: { result: "VALID" } };

describe("mobile offline admission sync (ADR-037)", () => {
  beforeEach(() => {
    rows.clear();
    post.mockReset();
    save.mockClear();
  });

  it("preserves a scan added while the previous upload is awaiting a response", async () => {
    await queueAdmission(scan("A"));
    const started = Promise.withResolvers<void>();
    const response = Promise.withResolvers<typeof valid>();
    post.mockImplementationOnce(() => {
      started.resolve();
      return response.promise;
    });
    const upload = sync();
    await started.promise;
    await queueAdmission(scan("B"));
    expect(await queued()).toEqual([scan("A"), scan("B")]);
    response.resolve(valid);
    expect(await upload).toEqual({ sent: 1, left: 1 });
    expect(await queued()).toEqual([scan("B")]);
    post.mockResolvedValueOnce(valid);
    expect(await sync()).toEqual({ sent: 1, left: 0 });
    expect(post.mock.calls.map(([, req]) => req.params.header["Idempotency-Key"])).toEqual(["A", "B"]);
  });

  it("serializes concurrent appends", async () => {
    await Promise.all([queueAdmission(scan("A")), queueAdmission(scan("B"))]);
    expect(await queued()).toEqual([scan("A"), scan("B")]);
  });

  it("does not overwrite unreadable storage or block subsequent writes after a read failure", async () => {
    rows.set("mds.scan.queue", "incomplete");
    await expect(queueAdmission(scan("B"))).rejects.toThrow();
    expect(save).not.toHaveBeenCalled();
    rows.set("mds.scan.queue", JSON.stringify([scan("A")]));
    await queueAdmission(scan("B"));
    expect(await queued()).toEqual([scan("A"), scan("B")]);
  });

  it("shares manual and timer syncs", async () => {
    await queueAdmission(scan("A"));
    await queueAdmission(scan("B"));
    post.mockResolvedValue(valid);
    const results = await Promise.all([sync(), sync()]);
    expect(results).toEqual([
      { sent: 2, left: 0 },
      { sent: 2, left: 0 },
    ]);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("replays a lost online response with the original device and key across restarts", async () => {
    await queueAdmission({ ...scan("A"), deviceId: "mobile" });
    vi.resetModules();
    const restarted = await import("./scanner");
    post.mockResolvedValueOnce(valid);
    await restarted.sync();
    expect(post).toHaveBeenCalledWith("/v1/temples/{templeId}/check-ins", {
      params: { path: { templeId: "t1" }, header: { "Idempotency-Key": "A" } },
      body: { code: "A", admit: 1, deviceId: "mobile" },
    });
  });

  it("retains network and server failures and records refusals before removing them", async () => {
    for (const k of ["A", "B", "C"]) await queueAdmission(scan(k));
    post
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ response: { status: 503 } })
      .mockResolvedValueOnce({ data: { result: "ALREADY_USED", message: "Already used" } });
    expect(await sync()).toEqual({ sent: 1, left: 2 });
    expect(await queued()).toEqual([scan("A"), scan("B")]);
    expect(await problems()).toEqual([
      {
        key: "C",
        templeId: "t1",
        at: scan("C").at,
        ref: "C",
        admit: 1,
        result: "ALREADY_USED",
        message: "Already used",
      },
    ]);
  });

  it("keeps a refused admission if saving the issue fails and recovers on retry", async () => {
    await queueAdmission(scan("A"));
    post.mockResolvedValue({ response: { status: 409 }, error: { detail: "Refused" } });
    save.mockImplementationOnce(async (key) => {
      expect(key).toBe("mds.scan.problems");
      throw new Error("storage full");
    });
    await expect(sync()).rejects.toThrow("storage full");
    expect(await queued()).toEqual([scan("A")]);
    expect(await sync()).toEqual({ sent: 1, left: 0 });
    expect(await problems()).toHaveLength(1);
  });
});

it("keeps other temples separate, retries rate limits and acknowledges one refusal", async () => {
  rows.clear();
  post.mockReset();
  await queueAdmission({ ...scan("B"), templeId: "t2" });
  await queueAdmission(scan("A"));
  post.mockResolvedValueOnce({ response: { status: 429 } });
  expect(await sync("t1")).toEqual({ sent: 0, left: 1 });
  expect(await queued()).toHaveLength(2);
  post.mockResolvedValueOnce({ data: { result: "ALREADY_USED", message: "used" } });
  await sync("t1");
  expect(await queued()).toEqual([{ ...scan("B"), templeId: "t2" }]);
  const [issue] = await problems();
  expect(issue?.templeId).toBe("t1");
  await acknowledge(issue!);
  expect(await problems()).toHaveLength(0);
});
