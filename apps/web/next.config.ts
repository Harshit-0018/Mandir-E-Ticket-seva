import type { NextConfig } from "next";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const dev = process.env.NODE_ENV !== "production";
/**
 * Free hosting (ADR-038): when the API lives on another site (e.g. *.onrender.com), the browser calls it
 * through this site at /backend, so session cookies stay first-party. Set NEXT_PUBLIC_API_URL to
 * https://<this site>/backend and API_PROXY_TARGET to the API's own address.
 */
const PROXY_TARGET = process.env.API_PROXY_TARGET?.replace(/\/$/, "");

/**
 * Content Security Policy (M8, ADR-034). Scripts and styles only from this site; the API is the only
 * other origin the browser talks to. 'unsafe-inline' scripts are needed by Next.js's inline bootstrap
 * without per-request nonces (nonces would make every page dynamic and disable ISR) — see SECURITY_REVIEW.md.
 */
function csp(extra: { img?: string } = {}): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${extra.img ? ` ${extra.img}` : ""}`,
    "font-src 'self' data:",
    `connect-src 'self'${API.startsWith("http") ? ` ${API}` : ""}`,
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: csp({ img: "https://upload.wikimedia.org" }) },
];

const config: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return PROXY_TARGET ? [{ source: "/backend/:path*", destination: `${PROXY_TARGET}/:path*` }] : [];
  },
  reactStrictMode: true,
  images: {
    // Until object storage arrives (ADR-028), photos come only from Wikimedia Commons with credit and licence.
    // The browser loads them straight from Commons' thumbnailer (see src/lib/image-loader.ts).
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    remotePatterns: [
      { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/wikipedia/commons/**" },
    ],
  },
  transpilePackages: ["@mds/design-tokens", "@mds/ui-web", "@mds/i18n"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
