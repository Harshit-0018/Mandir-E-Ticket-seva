import { describe, expect, it } from "vitest";
import {
  pae,
  PasetoError,
  peekFooter,
  privateKeyFromSeed,
  publicKeyFromRaw,
  rawPublicKey,
  signV4,
  verifyV4,
} from "./paseto.js";

// Official PASETO test vectors v4.public 4-S-1 / 4-S-2 (paseto-standard/test-vectors).
const SEED = Buffer.from("b4cbfb43df4ce210727d953e4a713307fa19bb7d9f85041438d9e11b942a3774", "hex");
const PUBLIC = "1eb9dbbbbc047c03fd70604e0071f0987e16b28b757225c11f00415d0e20b1a2";
const PAYLOAD = Buffer.from('{"data":"this is a signed message","exp":"2022-01-01T00:00:00+00:00"}');
const FOOTER = Buffer.from('{"kid":"zVhMiPBP9fRf2snEcT7gFTioeA9COcNy9DfgL1W60haN"}');
const T1 =
  "v4.public.eyJkYXRhIjoidGhpcyBpcyBhIHNpZ25lZCBtZXNzYWdlIiwiZXhwIjoiMjAyMi0wMS0wMVQwMDowMDowMCswMDowMCJ9bg_XBBzds8lTZShVlwwKSgeKpLT3yukTw6JUz3W4h_ExsQV-P0V54zemZDcAxFaSeef1QlXEFtkqxT1ciiQEDA";
const T2 =
  "v4.public.eyJkYXRhIjoidGhpcyBpcyBhIHNpZ25lZCBtZXNzYWdlIiwiZXhwIjoiMjAyMi0wMS0wMVQwMDowMDowMCswMDowMCJ9v3Jt8mx_TdM2ceTGoqwrh4yDFn0XsHvvV_D0DtwQxVrJEBMl0F2caAdgnpKlt4p7xBnx1HcO-SPo8FPp214HDw.eyJraWQiOiJ6VmhNaVBCUDlmUmYyc25FY1Q3Z0ZUaW9lQTlDT2NOeTlEZmdMMVc2MGhhTiJ9";

describe("PASETO v4.public", () => {
  const sk = privateKeyFromSeed(SEED);

  it("derives the vector's public key", () => {
    expect(rawPublicKey(sk).toString("hex")).toBe(PUBLIC);
  });

  it("matches the official test vectors", () => {
    expect(signV4(sk, PAYLOAD)).toBe(T1);
    expect(signV4(sk, PAYLOAD, FOOTER)).toBe(T2);
    const pk = publicKeyFromRaw(Buffer.from(PUBLIC, "hex"));
    expect(verifyV4(pk, T2).toString()).toBe(PAYLOAD.toString());
    expect(peekFooter(T2).toString()).toBe(FOOTER.toString());
  });

  it("rejects tampering, wrong keys and malformed tokens", () => {
    const pk = publicKeyFromRaw(Buffer.from(PUBLIC, "hex"));
    const tampered = T1.slice(0, 20) + (T1[20] === "A" ? "B" : "A") + T1.slice(21);
    expect(() => verifyV4(pk, tampered)).toThrow(PasetoError);
    expect(() => verifyV4(pk, `${T1}.eyJ4IjoxfQ`)).toThrow(PasetoError); // footer is signed too
    const other = privateKeyFromSeed(Buffer.alloc(32, 7));
    expect(() => verifyV4(publicKeyFromRaw(rawPublicKey(other)), T1)).toThrow(PasetoError);
    expect(() => verifyV4(pk, "v4.local.abc")).toThrow(PasetoError);
    expect(() => verifyV4(pk, "v4.public.***")).toThrow(PasetoError);
  });

  it("encodes PAE as specified", () => {
    expect(pae().toString("hex")).toBe("0000000000000000");
    expect(pae(Buffer.from("test")).toString("hex")).toBe("0100000000000000040000000000000074657374");
  });
});
