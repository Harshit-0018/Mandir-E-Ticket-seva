import { NextResponse } from "next/server";

/**
 * Optional password on the whole site while it is a private review (ADR-038): set SITE_USERNAME and
 * SITE_PASSWORD on the host to turn it on; leave them unset for a public site. Browsers show their own
 * sign-in box (HTTP Basic auth over HTTPS). Search engines are also told not to index.
 */
export function sitePasswordGate(authorization: string | null): NextResponse | null {
  const user = process.env.SITE_USERNAME;
  const pass = process.env.SITE_PASSWORD;
  if (!user || !pass) return null;
  const expected = `Basic ${btoa(`${user}:${pass}`)}`;
  if (authorization && safeEqual(authorization, expected)) return null;
  return new NextResponse("Private review site: sign in to continue.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Mandir Darshan Seva review", charset="UTF-8"',
      "X-Robots-Tag": "noindex",
    },
  });
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
