import { ed25519 } from "@noble/curves/ed25519.js";

/**
 * PASETO v4.public verification for offline scanning (ADR-037), mirroring the API's implementation
 * (ADR-031) and checked against the official test vectors. Ed25519 comes from @noble/curves (audited,
 * no native code).
 */
const HEADER = "v4.public.";
const SIG_BYTES = 64;
const enc = new TextEncoder();
const dec = new TextDecoder();

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const LOOKUP = new Map([...ALPHABET].map((ch, i) => [ch, i]));

export function fromBase64url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("Invalid base64url");
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of s) {
    buffer = (buffer << 6) | LOOKUP.get(ch)!;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

function le64(n: number): Uint8Array {
  const b = new Uint8Array(8);
  let v = n;
  for (let i = 0; i < 8; i++) {
    b[i] = v & 0xff;
    v = Math.floor(v / 256);
  }
  b[7]! &= 0x7f;
  return b;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function pae(...pieces: Uint8Array[]): Uint8Array {
  return concat([le64(pieces.length), ...pieces.flatMap((p) => [le64(p.length), p])]);
}

/** The footer before verification, only to pick the key. Never trust it on its own. */
export function peekFooter(token: string): string {
  const parts = token.split(".");
  if (parts.length < 3 || parts.length > 4 || `${parts[0]}.${parts[1]}.` !== HEADER)
    throw new Error("Not v4.public");
  return parts[3] ? dec.decode(fromBase64url(parts[3])) : "";
}

/** The signed message, or throws. */
export function verifyV4(publicKey: Uint8Array, token: string, implicit = ""): string {
  const parts = token.split(".");
  const footer = parts[3] ? fromBase64url(parts[3]) : new Uint8Array(0);
  peekFooter(token);
  const body = fromBase64url(parts[2]!);
  if (body.length <= SIG_BYTES) throw new Error("Token too short");
  const message = body.subarray(0, body.length - SIG_BYTES);
  const sig = body.subarray(body.length - SIG_BYTES);
  const ok = ed25519.verify(sig, pae(enc.encode(HEADER), message, footer, enc.encode(implicit)), publicKey);
  if (!ok) throw new Error("Invalid signature");
  return dec.decode(message);
}

export interface PassClaims {
  bid: string;
  pax: number;
  iat: string;
  exp: string;
}

/** Verifies a pass against the pack's keys. */
export function verifyPass(
  token: string,
  keys: { kid: string; publicKey: string }[],
  implicit: string,
): { ok: true; claims: PassClaims } | { ok: false } {
  try {
    const { kid } = JSON.parse(peekFooter(token) || "{}") as { kid?: string };
    const key = keys.find((k) => k.kid === kid);
    if (!key) return { ok: false };
    const claims = JSON.parse(verifyV4(fromBase64url(key.publicKey), token, implicit)) as PassClaims;
    if (typeof claims.bid !== "string" || typeof claims.pax !== "number") return { ok: false };
    return { ok: true, claims };
  } catch {
    return { ok: false };
  }
}
