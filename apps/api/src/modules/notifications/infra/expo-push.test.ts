import { describe, expect, it, vi } from "vitest";
import { pushCopy } from "../application/push-templates.js";
import { ExpoPushSender } from "./push-senders.js";

const msg = (i: number) => ({
  to: `ExponentPushToken[token${String(i).padStart(10, "0")}]`,
  title: "t",
  body: "b",
  data: { kind: "BOOKING_CONFIRMED" as const, path: "/bookings/ABC" },
});

describe("ExpoPushSender", () => {
  it("sends in batches of 100 and reads each ticket", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const batch = JSON.parse(String(init!.body)) as unknown[];
      return new Response(
        JSON.stringify({
          data: batch.map((_, i) =>
            i === 0
              ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } }
              : { status: "ok", id: "x" },
          ),
        }),
        { status: 200 },
      );
    });
    const sender = new ExpoPushSender("access-token-for-tests-xyz", fetchImpl as unknown as typeof fetch);
    const results = await sender.send(Array.from({ length: 150 }, (_, i) => msg(i)));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://exp.host/--/api/v2/push/send");
    expect((init!.headers as Record<string, string>).authorization).toBe("Bearer access-token-for-tests-xyz");
    expect(JSON.parse(String(init!.body))[1]).toMatchObject({ channelId: "default", priority: "high" });
    expect(results).toHaveLength(150);
    expect(results[0]).toEqual({ ok: false, deviceGone: true, error: "DeviceNotRegistered" });
    expect(results[100]).toMatchObject({ deviceGone: true });
    expect(results[1]).toEqual({ ok: true, deviceGone: false });
  });

  it("fails the batch on an HTTP error so the caller can log it", async () => {
    const sender = new ExpoPushSender(
      undefined,
      (async () => new Response("", { status: 503 })) as typeof fetch,
    );
    await expect(sender.send([msg(1)])).rejects.toThrow("503");
  });
});

describe("push copy", () => {
  it("is short, marks demos and speaks the phone's language", () => {
    const f = {
      templeName: "Temple",
      darshanName: "Darshan",
      localDate: "2026-12-07",
      localStart: "06:00",
      demo: true,
    };
    expect(pushCopy("BOOKING_REMINDER", "en", f)).toEqual({
      title: "[Demo] Your darshan is coming up",
      body: "Darshan at Temple, Mon, 7 Dec, 06:00 IST. Gates open 30 minutes before; keep your pass ready.",
    });
    expect(pushCopy("BOOKING_CONFIRMED", "hi", { ...f, demo: false }).title).toBe("बुकिंग पक्की हो गई");
    expect(pushCopy("WAITLIST_OFFER", "ta", { ...f, deadline: "4:35 pm IST" }).body).toContain("4:35 pm IST");
  });
});
