import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { withCsp } from "./lib/csp";
import { sitePasswordGate } from "./lib/site-password";

/** Optional review password for the console (ADR-038); the console has its own staff sign-in as well. */
export function proxy(req: NextRequest) {
  return (
    sitePasswordGate(req.headers.get("authorization")) ??
    withCsp(req, (i) => NextResponse.next(i), "https://upload.wikimedia.org")
  );
}

export const config = {
  matcher: [
    "/((?!_next/|backend/|favicon\\.ico|manifest\\.webmanifest|icon-\\d+\\.png|maskable-512\\.png|apple-icon\\.png|icon\\.svg).*)",
  ],
};
