/// <reference types="node" />
import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-crypto", () => ({}));
vi.mock("expo-web-browser", () => ({}));

const { base64Url, toBase64Url } = await import("./google");

describe("Google sign-in helpers (ADR-045)", () => {
  it("encodes bytes as base64url without padding, matching Node", () => {
    for (const n of [0, 1, 2, 3, 31, 32, 33]) {
      const b = randomBytes(n);
      expect(base64Url(new Uint8Array(b))).toBe(b.toString("base64url"));
    }
  });

  it("turns a base64 SHA-256 into the 43-character challenge the API expects", () => {
    const verifier = base64Url(new Uint8Array(randomBytes(32)));
    expect(verifier).toHaveLength(43);
    const challenge = toBase64Url(createHash("sha256").update(verifier).digest("base64"));
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
