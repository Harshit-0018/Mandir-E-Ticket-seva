import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import { AppException } from "../app-exception.js";
import type { AppRequest, Principal } from "./principal.js";

export const IS_PUBLIC = "mds:isPublic";

/** Marks a route as callable without a session. Every other route requires authentication. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentPrincipal = createParamDecorator((_: unknown, ctx: ExecutionContext): Principal => {
  const req = ctx.switchToHttp().getRequest<AppRequest>();
  if (!req.principal) throw new AppException("UNAUTHENTICATED", 401, "Authentication required");
  return req.principal;
});

/** Request id assigned by pino-http (x-request-id), for audit and outbox correlation. */
export const RequestId = createParamDecorator((_: unknown, ctx: ExecutionContext): string | undefined => {
  const id = (ctx.switchToHttp().getRequest<AppRequest>() as { id?: unknown }).id;
  return typeof id === "string" ? id : undefined;
});
