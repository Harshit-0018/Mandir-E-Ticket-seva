import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PlatformRole } from "@mds/contracts";
import { fromNodeHeaders } from "better-auth/node";
import { eq } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import { IS_PUBLIC } from "../../../common/auth/decorators.js";
import type { AppRequest } from "../../../common/auth/principal.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { platformRoles } from "../../tenancy/infra/schema.js";
import { AUTH, type Auth } from "./auth.js";

/** Global guard: every route requires a valid session unless marked @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== "http") return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session)
      throw new AppException("UNAUTHENTICATED", 401, "Authentication required", "Please sign in.");

    const roles = await this.db
      .select({ role: platformRoles.role })
      .from(platformRoles)
      .where(eq(platformRoles.userId, session.user.id));

    req.principal = {
      userId: session.user.id,
      email: session.user.email,
      name: session.user.name,
      platformRoles: roles.map((r) => PlatformRole.parse(r.role)),
    };
    return true;
  }
}
