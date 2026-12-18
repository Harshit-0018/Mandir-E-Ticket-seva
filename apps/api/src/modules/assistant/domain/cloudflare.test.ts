import { afterEach, describe, it, expect, vi } from "vitest";
import { infer, keepLocal } from "./cloudflare.js";
const env = { CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_AI_TOKEN: "x".repeat(24) };
const body = {
  question: "Plan a quiet morning for four",
  locale: "en" as const,
  allowAi: true,
  trip: {
    from: "2027-01-10",
    temples: ["do-not-send"],
    pace: "early" as const,
    party: 2,
    start: "06:00",
    end: "12:00",
  },
};
describe("Workers AI request boundary", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it.each([
    "name@example.invalid",
    "call १२३४५६७८९०",
    "My name is A",
    "my booking",
    "नाम है",
    "ஆதார்",
    "ఫోన్",
    "https://example.org",
    "OTP 1234",
    "I have diabetes",
  ])("keeps sensitive requests local (%#)", (q) => expect(keepLocal(q)).toBe(true));
  it("shares no saved plan or credentials in content", async () => {
    const mock = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({
        success: true,
        result: { response: '{"intents":["TRIP"],"pace":"calm","party":4}', usage: { total_tokens: 88 } },
      }),
    );
    vi.stubGlobal("fetch", mock);
    expect(await infer(env, body)).toEqual({
      value: { intents: ["TRIP"], pace: "calm", party: 4 },
      tokens: 88,
    });
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe(
      "https://api.cloudflare.com/client/v4/accounts/" +
        env.CLOUDFLARE_ACCOUNT_ID +
        "/ai/run/@cf/openai/gpt-oss-20b",
    );
    const format = JSON.parse(String(init.body)).response_format;
    expect(format.type).toBe("json_schema");
    expect(format.json_schema.additionalProperties).toBe(false);
    expect(format.json_schema.properties.party.maximum).toBe(20);
    expect(format.json_schema.properties.intents.items.enum).not.toContain("MY_BOOKINGS");
    expect(init.redirect).toBe("error");
    expect(init.body).not.toContain("do-not-send");
    expect(init.body).not.toContain(env.CLOUDFLARE_AI_TOKEN);
    expect(init.body).not.toContain("2027-01-10");
    expect(init.body).toContain(body.question);
  });
  it.each([
    { intents: [] },
    'Intro {"intents":["DRESS"]}',
    '\x60\x60\x60json\n{"intents":["DRESS"],"answer":"fake"}\n\x60\x60\x60',
    "invented answer",
    { intents: ["TRIP"], party: 0 },
    { intents: ["BOOKING"], href: "https://example.org" },
    { intents: ["TIMINGS"], answer: "made up" },
    { intents: ["TRIP"], start: "30:99" },
    { intents: ["CROWD", "TRIP"] },
    { intents: ["MY_BOOKINGS"] },
  ])("rejects untrusted output (%#)", async (output) => {
    vi.stubGlobal("fetch", async () => Response.json({ success: true, result: { response: output } }));
    expect((await infer(env, body)).value).toBeNull();
  });
  it.each(["ACCESSIBILITY", "DRESS", "FACILITIES", "BEST_TIME", "TIMINGS", "TRIP"])(
    "validates structured and fenced %s responses",
    async (intent) => {
      const value = { intents: [intent] };
      for (const result of [
        { response: value },
        {
          choices: [
            { message: { content: "\x60\x60\x60json\n" + JSON.stringify(value) + "\n\x60\x60\x60" } },
          ],
        },
      ]) {
        vi.stubGlobal("fetch", async () => Response.json({ success: true, result }));
        expect((await infer(env, body)).value).toEqual(value);
      }
    },
  );
  it("never retries rate limits", async () => {
    const mock = vi.fn(async () => new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", mock);
    await expect(infer(env, body)).rejects.toThrow("unavailable");
    expect(mock).toHaveBeenCalledTimes(1);
  });
});
