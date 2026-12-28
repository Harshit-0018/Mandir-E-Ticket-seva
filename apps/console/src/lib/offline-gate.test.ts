import { discardGateLists } from "./offline-gate";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queueAdmission, sync, queued, problems, acknowledge, loadPack } from "./offline-gate";
const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ api: { POST: post } }));
const rows = new Map<string, string>();
const save = vi.fn((key: string, value: string) => {
  rows.set(key, value);
});
const admission = {
  templeId: "t",
  ref: "ABCDEFGH12",
  code: "ABCDEFGH12",
  admit: 1,
  deviceId: "original",
  gateId: "east",
  key: "scan",
  at: new Date().toISOString(),
};
beforeEach(() => {
  rows.clear();
  post.mockReset();
  save.mockClear();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => rows.get(k) ?? null,
      setItem: save,
      removeItem: (k: string) => rows.delete(k),
    },
  });
  rows.set(
    "mds.gate.pack.t",
    JSON.stringify({
      templeId: "t",
      generatedAt: new Date().toISOString(),
      bookings: [
        {
          ref: admission.ref,
          status: "CONFIRMED",
          pax: 1,
          admitted: 0,
          opensAt: new Date(Date.now() - 60000).toISOString(),
          closesAt: new Date(Date.now() + 60000).toISOString(),
        },
      ],
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it("never claims success on blocked or unreadable storage", () => {
  save.mockImplementationOnce(() => {
    throw Error("full");
  });
  expect(() => queueAdmission(admission)).toThrow("full");
  expect(queued()).toHaveLength(0);
  rows.set("mds.gate.queue", "{");
  expect(() => queueAdmission(admission)).toThrow();
  expect(rows.get("mds.gate.queue")).toBe("{");
});
it("keeps the original gate and key on retry and retires a stale list", async () => {
  expect(queueAdmission(admission)).toBeNull();
  expect(queueAdmission(admission)).toBe("scanner.refresh");
  post
    .mockResolvedValueOnce({ response: { status: 401 } })
    .mockResolvedValueOnce({ data: { result: "VALID" } });
  expect(await sync("new", "t")).toEqual({ sent: 0, left: 1 });
  expect(await sync("new", "t")).toEqual({ sent: 1, left: 0 });
  expect(post.mock.calls[1]?.[1]).toMatchObject({
    params: { header: { "Idempotency-Key": "scan" } },
    body: { deviceId: "original", gateId: "east" },
  });
  expect(loadPack("t")).toBeNull();
});
it("retains the admission until the refusal is durable", async () => {
  queueAdmission(admission);
  post.mockResolvedValue({ data: { result: "ALREADY_USED", message: "used" } });
  save.mockImplementationOnce(() => {
    throw Error("full");
  });
  await expect(sync("device", "t")).rejects.toThrow();
  expect(queued()).toEqual([admission]);
  await sync("device", "t");
  expect(problems()).toHaveLength(1);
  acknowledge(problems()[0]!);
  expect(problems()).toEqual([]);
});

it("removes all downloaded lists but keeps admissions and unresolved conflicts on sign-out", () => {
  const keys = new Set([
    "mds.gate.pack.a",
    "mds.gate.queue",
    "mds.gate.pack.b",
    "mds.gate.problems",
    "mds.scanner.device",
  ]);
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return keys.size;
      },
      key: (i: number) => Array.from(keys)[i],
      removeItem: (key: string) => keys.delete(key),
    },
  });
  discardGateLists();
  expect(Array.from(keys)).toEqual(["mds.gate.queue", "mds.gate.problems", "mds.scanner.device"]);
});
