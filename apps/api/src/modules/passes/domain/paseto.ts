import { createPrivateKey, createPublicKey, type KeyObject, sign, verify } from "node:crypto";

/**
 * PASETO v4.public (https://github.com/paseto-standard/paseto-spec): Ed25519 signatures over
 * pre-authentication encoding (PAE). Built on Node's crypto; no third-party crypto code.
 */
const HEADER = "v4.public.";
const SIG_BYTES = 64;
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
const SPKI_ED25519_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

const b64url = (b: Buffer) => b.toString("base64url");
const fromB64url = (s: string) => {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new PasetoError("Invalid base64url");
  return Buffer.from(s, "base64url");
};

export class PasetoError extends Error {}

/** Little-endian 64-bit length with the top bit cleared, as the spec requires. */
function le64(n: number): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n) & 0x7fffffffffffffffn);
  return b;
}

export function pae(...pieces: Buffer[]): Buffer {
  return Buffer.concat([le64(pieces.length), ...pieces.flatMap((p) => [le64(p.length), p])]);
}

export function privateKeyFromSeed(seed: Buffer): KeyObject {
  if (seed.length !== 32) throw new PasetoError("Ed25519 seed must be 32 bytes");
  return createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, seed]), format: "der", type: "pkcs8" });
}

export function publicKeyFromRaw(raw: Buffer): KeyObject {
  if (raw.length !== 32) throw new PasetoError("Ed25519 public key must be 32 bytes");
  return createPublicKey({ key: Buffer.concat([SPKI_ED25519_PREFIX, raw]), format: "der", type: "spki" });
}

export function rawPublicKey(key: KeyObject): Buffer {
  return createPublicKey(key).export({ format: "der", type: "spki" }).subarray(SPKI_ED25519_PREFIX.length);
}

export function signV4(
  secretKey: KeyObject,
  message: Buffer,
  footer = Buffer.alloc(0),
  implicit = Buffer.alloc(0),
): string {
  const sig = sign(null, pae(Buffer.from(HEADER), message, footer, implicit), secretKey);
  return HEADER + b64url(Buffer.concat([message, sig])) + (footer.length ? `.${b64url(footer)}` : "");
}

/** Footer without verifying (to find the key id). Never trust it before `verifyV4`. */
export function peekFooter(token: string): Buffer {
  const parts = token.split(".");
  if (parts.length < 3 || parts.length > 4 || `${parts[0]}.${parts[1]}.` !== HEADER)
    throw new PasetoError("Not a v4.public token");
  return parts[3] ? fromB64url(parts[3]) : Buffer.alloc(0);
}

/** Returns the signed message, or throws PasetoError. */
export function verifyV4(publicKey: KeyObject, token: string, implicit = Buffer.alloc(0)): Buffer {
  const footer = peekFooter(token);
  const body = fromB64url(token.split(".")[2]!);
  if (body.length <= SIG_BYTES) throw new PasetoError("Token too short");
  const message = body.subarray(0, body.length - SIG_BYTES);
  const sig = body.subarray(body.length - SIG_BYTES);
  if (!verify(null, pae(Buffer.from(HEADER), message, footer, implicit), publicKey, sig)) {
    throw new PasetoError("Invalid signature");
  }
  return message;
}
