import createFetchClient, { type Middleware } from "openapi-fetch";
import type { paths } from "./generated/schema.js";

export type { paths } from "./generated/schema.js";

export interface ApiClientOptions {
  baseUrl: string;
  /** Include cookies (web/console session auth). */
  credentials?: RequestCredentials;
  fetch?: typeof globalThis.fetch;
}

/** Adds a per-request id so client logs and server traces can be correlated. */
const requestIdMiddleware: Middleware = {
  onRequest({ request }) {
    if (!request.headers.has("x-request-id") && typeof crypto !== "undefined" && "randomUUID" in crypto) {
      request.headers.set("x-request-id", crypto.randomUUID());
    }
    return request;
  },
};

export function createApiClient(options: ApiClientOptions) {
  const client = createFetchClient<paths>({
    baseUrl: options.baseUrl.replace(/\/$/, ""),
    credentials: options.credentials ?? "include",
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
  client.use(requestIdMiddleware);
  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;
