import type { PlatformRole } from "@mds/contracts";
import type { Request } from "express";
import type { TempleScope } from "./temple-scope.js";

/** The authenticated caller, resolved once per request by AuthGuard. */
export interface Principal {
  userId: string;
  email: string;
  name: string;
  platformRoles: PlatformRole[];
}

export interface AppRequest extends Request {
  principal?: Principal;
  templeScope?: TempleScope;
}
