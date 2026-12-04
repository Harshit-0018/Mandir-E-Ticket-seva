import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { sitePasswordGate } from "./lib/site-password";

/** Optional review password for the console (ADR-038); the console has its own staff sign-in as well. */
export function proxy(req: NextRequest) {
  return sitePasswordGate(req.headers.get("authorization")) ?? NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/|backend/|favicon\\.ico|manifest\\.webmanifest).*)"],
};
