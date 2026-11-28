import { describe, expect, it } from "vitest";
import { createApiClient } from "./index.js";

describe("createApiClient", () => {
  it("calls typed endpoints and attaches a request id", async () => {
    let seen: Request | undefined;
    const fakeFetch = async (input: Request) => {
      seen = input;
      return new Response(
        JSON.stringify({ status: "ok", service: "mds-api", version: "0.1.0", time: "2026-11-28T10:00:00Z" }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    };
    const api = createApiClient({ baseUrl: "http://api.test/", fetch: fakeFetch as typeof fetch });
    const { data, error } = await api.GET("/v1/health/live");
    expect(error).toBeUndefined();
    expect(data?.status).toBe("ok");
    expect(seen?.url).toBe("http://api.test/v1/health/live");
    expect(seen?.headers.get("x-request-id")).toBeTruthy();
  });
});
