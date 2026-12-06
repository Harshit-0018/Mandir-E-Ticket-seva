import type { ErrorEvent } from "@sentry/node";
import { describe, expect, it } from "vitest";
import { scrub } from "./error-reporting.js";

describe("error reporting scrubber", () => {
  it("keeps the method and path but drops everything personal", () => {
    const event = scrub({
      type: undefined,
      user: { email: "devotee@example.com", ip_address: "1.2.3.4" },
      breadcrumbs: [{ message: "signed in devotee@example.com" }],
      extra: { body: { attendees: [{ displayName: "Amma" }] } },
      request: {
        method: "POST",
        url: "https://api.example.org/v1/bookings?ref=ABC",
        cookies: { session: "secret" },
        headers: { authorization: "Bearer x", cookie: "y" },
        data: { attendees: [{ displayName: "Amma" }] },
        query_string: "ref=ABC",
      },
    } as ErrorEvent);
    expect(event.request).toEqual({ method: "POST", url: "https://api.example.org/v1/bookings" });
    const text = JSON.stringify(event);
    for (const secret of ["devotee@example.com", "Amma", "Bearer", "secret", "1.2.3.4", "ref=ABC"]) {
      expect(text).not.toContain(secret);
    }
  });
});
