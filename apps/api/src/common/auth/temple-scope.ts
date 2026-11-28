import type { TempleRole } from "@mds/contracts";

const token = Symbol("TempleScope");

/**
 * Proof that the caller holds an ACTIVE membership in `templeId` and passed a permission check.
 * Only TempleAccessGuard can create one (via the module-private token), so repository methods that
 * require a TempleScope cannot be called with an unchecked, client-supplied temple id (ADR-012).
 */
export class TempleScope {
  private constructor(
    readonly templeId: string,
    readonly userId: string,
    readonly role: TempleRole,
    readonly membershipId: string,
  ) {}

  /** @internal Used by TempleAccessGuard and tests only. */
  static create(
    key: typeof token,
    v: { templeId: string; userId: string; role: TempleRole; membershipId: string },
  ): TempleScope {
    if (key !== token) throw new Error("TempleScope can only be created by TempleAccessGuard");
    return new TempleScope(v.templeId, v.userId, v.role, v.membershipId);
  }
}

/** @internal */
export const TEMPLE_SCOPE_TOKEN: typeof token = token;
