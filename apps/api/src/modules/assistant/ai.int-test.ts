import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { Clock } from "../../common/clock.js";
import { type Harness, startHarness } from "../../test-support/harness.js";
import { AiService } from "./application/ai.service.js";
import { randomInt } from "node:crypto";

describe("optional Narad interpretation with real Valkey", () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness({
      NARAD_AI_FREE_ONLY: "true",
      CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
      CLOUDFLARE_AI_TOKEN: "x".repeat(24),
      NARAD_AI_DAILY_LIMIT: "2",
    });
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await h.close();
  });
  it("requires consent, caps concurrent attempts, rejects invalid replies and cools down after an outage", async () => {
    const api = request(h.app.getHttpServer());
    const ai = h.app.get(AiService);
    const date = new Date(Date.UTC(randomInt(3100, 8800), 1, 1));
    vi.spyOn(h.app.get(Clock), "now").mockImplementation(() => new Date(date));
    const mock = vi.fn(async () =>
      Response.json({
        success: true,
        result: {
          response: JSON.stringify({ intents: ["TRIP"], party: 4, pace: "relaxed" }),
          usage: { total_tokens: 70 },
        },
      }),
    );
    vi.stubGlobal("fetch", mock);
    await api.get("/v1/assistant/capabilities").expect(200, { cloudflare: true });
    const ask = (question: string, allowAi = true) =>
      api.post("/v1/assistant/ask").send({ question, allowAi }).expect(200);
    await ask("help me with a family itinerary", false);
    await ask("Plan my trip, phone 123456789");
    expect(mock).not.toHaveBeenCalled();
    expect((await ai.status()).today).toMatchObject({ private: 1, requests: 0 });
    const first = await ask("We are a family of four organising a gentle day out");
    expect((await ai.status()).today).toMatchObject({ requests: 1, accepted: 1, failures: 0 });
    expect(first.body).toMatchObject({ aiStatus: "assisted", trip: { party: 4, pace: "relaxed" } });
    mock.mockImplementation(async () =>
      Response.json({ success: true, result: { response: "untrusted prose" } }),
    );
    const body = { locale: "en" as const, question: "I need a calm pilgrimage", allowAi: true };
    await Promise.all(Array.from({ length: 6 }, () => ai.interpret(body)));
    expect(mock).toHaveBeenCalledTimes(2);
    expect((await ai.status()).today).toMatchObject({
      requests: 2,
      accepted: 1,
      rejected: 1,
      blocked: 5,
      private: 1,
      tokens: 70,
    });
    date.setUTCDate(2);
    mock.mockImplementation(async () => new Response(null, { status: 429 }));
    expect((await ask("plan my trip")).body.aiStatus).toBe("fallback");
    await ask("plan my trip");
    expect(mock).toHaveBeenCalledTimes(3);
    expect((await ai.status()).today).toMatchObject({ failures: 1, blocked: 1 });
    date.setUTCDate(3);
    mock.mockImplementation(async () =>
      Response.json({
        success: true,
        result: {
          response: {
            intents: ["TRIP"],
            party: 1,
            pace: "early",
            start: "10:00",
            opening: "Bilkul! {answer}",
          },
        },
      }),
    );
    const saved = {
      temples: [],
      from: date.toISOString().slice(0, 10),
      party: 4,
      pace: "relaxed",
      start: "06:00",
      end: "18:00",
      hinglish: true,
    };
    const next = await api
      .post("/v1/assistant/ask")
      .send({ question: "Kal shaam 5 baje tak", allowAi: true, trip: saved })
      .expect(200);
    expect(next.body.trip).toMatchObject({ party: 4, start: "06:00", end: "17:00", pace: "relaxed" });
    expect(next.body.answer).toMatch(/^Bilkul!/);
  });
});
