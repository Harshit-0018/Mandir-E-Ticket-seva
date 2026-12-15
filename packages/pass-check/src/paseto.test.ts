/// <reference types="node" />
import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { pae, verifyPass, verifyV4 } from "./paseto.js";

// Official PASETO v4.public test vector 4-S-2 (paseto-standard/test-vectors), as in the API's tests.
const PUBLIC = Uint8Array.from(
  Buffer.from("1eb9dbbbbc047c03fd70604e0071f0987e16b28b757225c11f00415d0e20b1a2", "hex"),
);
const T2 =
  "v4.public.eyJkYXRhIjoidGhpcyBpcyBhIHNpZ25lZCBtZXNzYWdlIiwiZXhwIjoiMjAyMi0wMS0wMVQwMDowMDowMCswMDowMCJ9v3Jt8mx_TdM2ceTGoqwrh4yDFn0XsHvvV_D0DtwQxVrJEBMl0F2caAdgnpKlt4p7xBnx1HcO-SPo8FPp214HDw.eyJraWQiOiJ6VmhNaVBCUDlmUmYyc25FY1Q3Z0ZUaW9lQTlDT2NOeTlEZmdMMVc2MGhhTiJ9";

describe("offline pass verification (PASETO v4.public)", () => {
  it("matches the official test vector and rejects tampering", () => {
    expect(verifyV4(PUBLIC, T2)).toBe(
      '{"data":"this is a signed message","exp":"2022-01-01T00:00:00+00:00"}',
    );
    const tampered = T2.slice(0, 30) + (T2[30] === "A" ? "B" : "A") + T2.slice(31);
    expect(() => verifyV4(PUBLIC, tampered)).toThrow();
    expect(() => verifyV4(PUBLIC, T2, "mds-pass-v1")).toThrow(); // implicit assertion is signed too
    expect(Buffer.from(pae(new TextEncoder().encode("test"))).toString("hex")).toBe(
      "0100000000000000040000000000000074657374",
    );
  });

  it("verifies a pass signed the way the API signs it, with the right key only", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const raw = publicKey.export({ format: "der", type: "spki" }).subarray(12);
    const message = Buffer.from(
      JSON.stringify({
        bid: "ABCDEFGH12",
        pax: 2,
        iat: "2026-12-06T18:00:00.000Z",
        exp: "2026-12-07T02:00:00.000Z",
      }),
    );
    const footer = Buffer.from(JSON.stringify({ kid: "k1" }));
    const sig = sign(
      null,
      Buffer.from(pae(Buffer.from("v4.public."), message, footer, Buffer.from("mds-pass-v1"))),
      privateKey,
    );
    const token = `v4.public.${Buffer.concat([message, sig]).toString("base64url")}.${footer.toString("base64url")}`;
    const keys = [{ kid: "k1", publicKey: raw.toString("base64url") }];
    expect(verifyPass(token, keys, "mds-pass-v1")).toEqual({
      ok: true,
      claims: { bid: "ABCDEFGH12", pax: 2, iat: "2026-12-06T18:00:00.000Z", exp: "2026-12-07T02:00:00.000Z" },
    });
    expect(verifyPass(token, [{ kid: "k2", publicKey: raw.toString("base64url") }], "mds-pass-v1").ok).toBe(
      false,
    );
    expect(verifyPass(token, keys, "other").ok).toBe(false);
    expect(verifyPass("ABCDEFGH12", keys, "mds-pass-v1").ok).toBe(false);
  });
});
