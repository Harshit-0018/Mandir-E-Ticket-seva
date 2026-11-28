import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ApiForbiddenResponse, ApiParam } from "@nestjs/swagger";
import {
  type PlatformPermission,
  platformRolesAllow,
  type TemplePermission,
  TempleRole,
  templeRoleAllows,
} from "@mds/contracts";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { DRIZZLE, type Database } from "../../infra/database/database.module.js";
import { memberships, temples } from "../../modules/tenancy/infra/schema.js";
import { AppException } from "../app-exception.js";
import type { AppRequest } from "./principal.js";
import { TEMPLE_SCOPE_TOKEN, TempleScope } from "./temple-scope.js";

export const TEMPLE_PERMISSION = "mds:templePermission";
export const PLATFORM_PERMISSION = "mds:platformPermission";

const forbidden = () =>
  new AppException("FORBIDDEN", 403, "Not allowed", "You do not have access to this action.");

@Injectable()
export class TempleAccessGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.get<TemplePermission>(TEMPLE_PERMISSION, ctx.getHandler());
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const principal = req.principal;
    if (!principal) throw new AppException("UNAUTHENTICATED", 401, "Authentication required");

    const templeId = z.uuid().safeParse(req.params.templeId);
    if (!templeId.success) throw new AppException("NOT_FOUND", 404, "Temple not found");

    const [m] = await this.db
      .select({ id: memberships.id, role: memberships.role, status: memberships.status })
      .from(memberships)
      .innerJoin(temples, eq(temples.id, memberships.templeId))
      .where(and(eq(memberships.templeId, templeId.data), eq(memberships.userId, principal.userId)))
      .limit(1);

    if (!m || m.status !== "ACTIVE") throw forbidden();
    const role = TempleRole.parse(m.role);
    if (!templeRoleAllows(role, permission)) throw forbidden();

    req.templeScope = TempleScope.create(TEMPLE_SCOPE_TOKEN, {
      templeId: templeId.data,
      userId: principal.userId,
      role,
      membershipId: m.id,
    });
    return true;
  }
}

@Injectable()
export class PlatformAccessGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const permission = this.reflector.get<PlatformPermission>(PLATFORM_PERMISSION, ctx.getHandler());
    const principal = ctx.switchToHttp().getRequest<AppRequest>().principal;
    if (!principal) throw new AppException("UNAUTHENTICATED", 401, "Authentication required");
    if (!platformRolesAllow(principal.platformRoles, permission)) throw forbidden();
    return true;
  }
}

/** Route under /temples/:templeId requiring an ACTIVE membership whose role grants `permission`. */
export const RequireTemplePermission = (permission: TemplePermission) =>
  applyDecorators(
    SetMetadata(TEMPLE_PERMISSION, permission),
    UseGuards(TempleAccessGuard),
    ApiParam({ name: "templeId", format: "uuid" }),
    ApiForbiddenResponse({ description: `Requires temple permission ${permission}` }),
  );

/** Route requiring a platform role that grants `permission`. */
export const RequirePlatformPermission = (permission: PlatformPermission) =>
  applyDecorators(
    SetMetadata(PLATFORM_PERMISSION, permission),
    UseGuards(PlatformAccessGuard),
    ApiForbiddenResponse({ description: `Requires platform permission ${permission}` }),
  );

export const CurrentTempleScope = createParamDecorator((_: unknown, ctx: ExecutionContext): TempleScope => {
  const scope = ctx.switchToHttp().getRequest<AppRequest>().templeScope;
  if (!scope) throw new Error("CurrentTempleScope used on a route without RequireTemplePermission");
  return scope;
});
