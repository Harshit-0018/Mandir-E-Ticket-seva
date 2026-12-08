import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gt } from "drizzle-orm";
import { ENV } from "../../../config/config.module.js";
import { authBaseUrl, type Env } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { verifications } from "../infra/schema.js";

/** Where the phone's browser returns to the app (the app's own link scheme, `app.json`). */
export const MOBILE_RETURN_URL = "mandirdarshan://auth";
const CODE_TTL_MS = 2 * 60_000;
const PREFIX = "google-mobile:";

const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");

/**
 * "Continue with Google" in the app (ADR-045). The phone's browser does the Google sign-in on our own domain;
 * the session token never travels in a link. Instead the app gets a one-time code (2 minutes) that only it can
 * redeem, because redeeming needs the secret `verifier` whose SHA-256 (`challenge`) the app sent at the start —
 * the same idea as PKCE, so another app that registered our link scheme cannot use an intercepted code.
 */
@Injectable()
export class GoogleMobileService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {}

  finishUrl(challenge: string): string {
    return `${authBaseUrl(this.env)}/v1/sign-in/google/mobile/finish?challenge=${encodeURIComponent(challenge)}`;
  }

  /** Stores a one-time code for this signed session token and challenge; returns the code. */
  async issue(token: string, challenge: string): Promise<string> {
    const code = randomBytes(32).toString("base64url");
    await this.db.insert(verifications).values({
      id: randomUUID(),
      identifier: `${PREFIX}${sha256(code)}`,
      value: JSON.stringify({ token, challenge }),
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    });
    return code;
  }

  /** The session token for a code and its verifier, once; null if unknown, expired, used or the wrong verifier. */
  async redeem(code: string, verifier: string): Promise<string | null> {
    const [row] = await this.db
      .delete(verifications)
      .where(
        and(
          eq(verifications.identifier, `${PREFIX}${sha256(code)}`),
          gt(verifications.expiresAt, new Date()),
        ),
      )
      .returning({ value: verifications.value });
    if (!row) return null;
    const { token, challenge } = JSON.parse(row.value) as { token: string; challenge: string };
    const a = Buffer.from(sha256(verifier));
    const b = Buffer.from(challenge);
    return a.length === b.length && timingSafeEqual(a, b) ? token : null;
  }
}
