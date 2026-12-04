import { randomBytes } from "node:crypto";
import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { PASS_IMPLICIT_ASSERTION, PASS_TOKEN_PREFIX } from "@mds/contracts";
import { eq } from "drizzle-orm";
import type { KeyObject } from "node:crypto";
import { z } from "zod";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import {
  PasetoError,
  peekFooter,
  privateKeyFromSeed,
  publicKeyFromRaw,
  rawPublicKey,
  signV4,
  verifyV4,
} from "../domain/paseto.js";
import { signingKeys } from "../infra/schema.js";

/** Claims inside a pass. Deliberately minimal: no names, no user id. */
export interface PassClaims {
  /** Booking reference. */
  bid: string;
  pax: number;
  /** ISO 8601. */
  iat: string;
  exp: string;
}

const Claims = z.object({
  bid: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{10}$/),
  pax: z.number().int().min(1).max(20),
  iat: z.iso.datetime({ offset: true }),
  exp: z.iso.datetime({ offset: true }),
});
const Footer = z.object({ kid: z.string().min(1).max(40) });
/** Binds tokens to this application so they cannot be replayed as another PASETO-protected format. */
const IMPLICIT = Buffer.from(PASS_IMPLICIT_ASSERTION);

export type VerifyFailure = "MALFORMED" | "UNKNOWN_KEY" | "BAD_SIGNATURE";

/**
 * Signs and verifies passes (ADR-016). The private key comes from the environment (a secrets manager in
 * production); its public half is registered in `signing_keys` so every process — API, worker, future
 * key rotations — can verify passes signed by any active or retired key.
 */
@Injectable()
export class PassTokenService implements OnModuleInit {
  private readonly log = new Logger(PassTokenService.name);
  private secret!: KeyObject;
  private kid!: string;
  /** Verification keys cached for a minute, so retiring or revoking a key takes effect without restarts. */
  private readonly publicKeys = new Map<string, { key: KeyObject; at: number }>();

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.env.TICKET_SIGNING_KEY && this.env.TICKET_KEY_ID) {
      this.secret = privateKeyFromSeed(Buffer.from(this.env.TICKET_SIGNING_KEY, "base64url"));
      this.kid = this.env.TICKET_KEY_ID;
    } else {
      // Development/test only (env validation forbids this in production): passes from earlier runs
      // stay verifiable because every temporary public key is registered below.
      this.secret = privateKeyFromSeed(randomBytes(32));
      this.kid = `dev-${randomBytes(6).toString("base64url")}`;
      this.log.warn(
        `Using a temporary pass-signing key (${this.kid}); set TICKET_SIGNING_KEY for stable passes`,
      );
    }
    const publicKey = rawPublicKey(this.secret).toString("base64url");
    const [existing] = await this.db.select().from(signingKeys).where(eq(signingKeys.kid, this.kid));
    if (existing && existing.publicKey !== publicKey) {
      throw new Error(
        `Signing key id ${this.kid} is already registered with a different key; use a new TICKET_KEY_ID`,
      );
    }
    if (!existing)
      await this.db.insert(signingKeys).values({ kid: this.kid, publicKey }).onConflictDoNothing();
    this.publicKeys.set(this.kid, {
      key: publicKeyFromRaw(Buffer.from(publicKey, "base64url")),
      at: Date.now(),
    });
  }

  sign(claims: PassClaims): string {
    return signV4(
      this.secret,
      Buffer.from(JSON.stringify({ bid: claims.bid, pax: claims.pax, iat: claims.iat, exp: claims.exp })),
      Buffer.from(JSON.stringify({ kid: this.kid })),
      IMPLICIT,
    );
  }

  /** Public keys that verify passes (active and retired; never revoked), for offline scanners. */
  async verificationKeys(): Promise<{ kid: string; publicKey: string }[]> {
    const rows = await this.db.select().from(signingKeys);
    return rows.filter((r) => r.status !== "REVOKED").map((r) => ({ kid: r.kid, publicKey: r.publicKey }));
  }

  static looksLikeToken(code: string): boolean {
    return code.startsWith(PASS_TOKEN_PREFIX);
  }

  /** Verified claims, or the reason verification failed. Expiry is the caller's business. */
  async verify(
    token: string,
  ): Promise<{ ok: true; claims: PassClaims } | { ok: false; reason: VerifyFailure }> {
    let kid: string;
    try {
      const footer = Footer.safeParse(JSON.parse(peekFooter(token).toString("utf8") || "null"));
      if (!footer.success) return { ok: false, reason: "MALFORMED" };
      kid = footer.data.kid;
    } catch {
      return { ok: false, reason: "MALFORMED" };
    }
    const key = await this.publicKey(kid);
    if (!key) return { ok: false, reason: "UNKNOWN_KEY" };
    try {
      const claims = Claims.safeParse(JSON.parse(verifyV4(key, token, IMPLICIT).toString("utf8")));
      return claims.success ? { ok: true, claims: claims.data } : { ok: false, reason: "MALFORMED" };
    } catch (err) {
      if (err instanceof PasetoError) return { ok: false, reason: "BAD_SIGNATURE" };
      return { ok: false, reason: "MALFORMED" };
    }
  }

  private async publicKey(kid: string): Promise<KeyObject | null> {
    const cached = this.publicKeys.get(kid);
    if (cached && Date.now() - cached.at < 60_000) return cached.key;
    const [row] = await this.db.select().from(signingKeys).where(eq(signingKeys.kid, kid)).limit(1);
    const key =
      row && row.status !== "REVOKED" ? publicKeyFromRaw(Buffer.from(row.publicKey, "base64url")) : null;
    // Only usable keys are cached; unknown ids are looked up again (another process may register them).
    if (key) this.publicKeys.set(kid, { key, at: Date.now() });
    else this.publicKeys.delete(kid);
    return key;
  }
}
