import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytes } from "expo-crypto";
import * as WebBrowser from "expo-web-browser";

/** Where the phone's browser comes back to the app (the app's link scheme; the API redirects here). */
export const GOOGLE_RETURN_URL = "mandirdarshan://auth";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** base64url without padding (no reliance on btoa/Buffer in the app's JavaScript engine). */
export function base64Url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]!;
    if (i + 1 < bytes.length) out += ALPHABET[(n >> 6) & 63]!;
    if (i + 2 < bytes.length) out += ALPHABET[n & 63]!;
  }
  return out;
}

export const toBase64Url = (b64: string) => b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export type GoogleResult =
  { ok: true; code: string; verifier: string } | { ok: false; reason: "cancelled" | "failed" };

/**
 * Google sign-in in the phone's browser (ADR-045). A fresh secret `verifier` stays in the app; only its SHA-256
 * goes out. The browser returns a one-time code, which is worthless without the verifier.
 */
export async function googleInBrowser(startUrl: string): Promise<GoogleResult> {
  const verifier = base64Url(getRandomBytes(32));
  const challenge = toBase64Url(
    await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier, { encoding: CryptoEncoding.BASE64 }),
  );
  const res = await WebBrowser.openAuthSessionAsync(
    `${startUrl}?challenge=${encodeURIComponent(challenge)}`,
    GOOGLE_RETURN_URL,
  );
  if (res.type !== "success") return { ok: false, reason: "cancelled" };
  const params = new URLSearchParams(res.url.split("?")[1] ?? "");
  const code = params.get("code");
  return code ? { ok: true, code, verifier } : { ok: false, reason: "failed" };
}
