import { describe, expect, it } from "vitest";
import {
  generateInvitationToken,
  hashInvitationToken,
  invitationExpiry,
  invitationState,
  INVITATION_TTL_DAYS,
} from "./invitation.js";

describe("invitation tokens", () => {
  it("are long, URL-safe and unique", () => {
    const a = generateInvitationToken();
    const b = generateInvitationToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });

  it("hash deterministically and never equal the raw token", () => {
    const t = generateInvitationToken();
    expect(hashInvitationToken(t)).toBe(hashInvitationToken(t));
    expect(hashInvitationToken(t)).not.toContain(t);
  });
});

describe("invitationState", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  const base = { acceptedAt: null, revokedAt: null, expiresAt: invitationExpiry(now) };

  it("is open until it expires", () => {
    expect(invitationState(base, now)).toBe("OPEN");
    const later = new Date(now.getTime() + INVITATION_TTL_DAYS * 86_400_000);
    expect(invitationState(base, later)).toBe("EXPIRED");
  });

  it("reports accepted and revoked before expiry", () => {
    expect(invitationState({ ...base, acceptedAt: now }, now)).toBe("ACCEPTED");
    expect(invitationState({ ...base, revokedAt: now }, now)).toBe("REVOKED");
  });
});
