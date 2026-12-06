import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

/**
 * Free hosting (ADR-038): when the API lives on another site (e.g. *.onrender.com), the browser calls it
 * through this site at /backend, so session cookies stay first-party. Set NEXT_PUBLIC_API_URL to
 * https://<this site>/backend and API_PROXY_TARGET to the API's own address.
 */
const PROXY_TARGET = process.env.API_PROXY_TARGET?.replace(/\/$/, "");

// The Content-Security-Policy is set per request with a nonce in src/proxy.ts (lib/csp.ts).
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
  { key: "X-Frame-Options", value: "DENY" },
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

// Error reporting (ADR-043). Source maps are uploaded only when SENTRY_AUTH_TOKEN, SENTRY_ORG and
// SENTRY_PROJECT are set in the build environment; otherwise the build is unchanged.
export default withSentryConfig(config, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  telemetry: false,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
