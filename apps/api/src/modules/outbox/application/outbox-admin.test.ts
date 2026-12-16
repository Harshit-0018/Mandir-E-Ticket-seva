import { describe, expect, it } from "vitest";
import { sanitiseError } from "./outbox-admin.js";

describe("failed message errors shown to platform staff", () => {
  it("masks emails, phone numbers and tokens", () => {
    const out = sanitiseError(
      "Brevo 400: invalid recipient asha.devi@example.com (+91 98765 43210) key xkeysib-0123456789abcdef0123456789abcdef",
    );
    expect(out).not.toContain("asha");
    expect(out).not.toContain("98765");
    expect(out).not.toContain("0123456789abcdef0123");
    expect(out).toContain("[email]");
    expect(out).toContain("Brevo 400");
  });
  it("keeps empty errors empty", () => {
    expect(sanitiseError(null)).toBeNull();
  });
});
