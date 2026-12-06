import type { ErrorEvent, init } from "@sentry/nextjs";

/**
 * Error reporting settings shared by the browser and the server (ADR-043). Off unless
 * NEXT_PUBLIC_SENTRY_DSN is set. Nothing personal is collected: no user, cookies, headers, bodies,
 * query strings or breadcrumbs (they could carry names, emails or booking details).
 */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

/** The Sentry ingest origin, allowed in the Content Security Policy's connect-src. */
export function sentryOrigin(): string {
  try {
    return SENTRY_DSN ? new URL(SENTRY_DSN).origin : "";
  } catch {
    return "";
  }
}

export const SENTRY_OPTIONS: Parameters<typeof init>[0] = {
  dsn: SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
  release: process.env.NEXT_PUBLIC_APP_VERSION,
  tracesSampleRate: 0,
  maxBreadcrumbs: 0,
  beforeBreadcrumb: () => null,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
  },
  beforeSend: (event: ErrorEvent): ErrorEvent => {
    delete event.user;
    delete event.breadcrumbs;
    delete event.extra;
    if (event.request) event.request = { url: event.request.url?.split("?")[0] };
    return event;
  },
};
