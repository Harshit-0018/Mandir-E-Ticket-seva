import { type NextRequest, NextResponse } from "next/server";
import { withCsp } from "./lib/csp";
import { sitePasswordGate } from "./lib/site-password";

/**
 * Website language routing (ADR-033). English lives at plain paths ("/temples") and Hindi under
 * "/hi" ("/hi/temples"), Tamil under "/ta", Telugu under "/te". Internally every page sits under app/[locale], so plain paths are rewritten
 * to "/en/…"; an explicit "/en/…" address redirects to its plain form so each page has one URL.
 */
const IMG = "https://upload.wikimedia.org";

export function proxy(req: NextRequest) {
  const locked = sitePasswordGate(req.headers.get("authorization"));
  if (locked) return locked;
  const { pathname, search } = req.nextUrl;
  for (const l of ["hi", "ta", "te"])
    if (pathname === `/${l}` || pathname.startsWith(`/${l}/`))
      return withCsp(req, (i) => NextResponse.next(i), IMG);
  if (pathname === "/en" || pathname.startsWith("/en/")) {
    const url = req.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  const url = req.nextUrl.clone();
  url.pathname = `/en${pathname === "/" ? "" : pathname}`;
  url.search = search;
  return withCsp(req, (i) => NextResponse.rewrite(url, i), IMG);
}

export const config = {
  // Everything except Next internals, the revalidation API, the API pass-through (/backend, which has its
  // own sign-in) and root-level files (icon, robots, sitemap).
  matcher: ["/((?!_next/|api/|backend/|icon\\.svg|robots\\.txt|sitemap\\.xml|favicon\\.ico).*)"],
};
