import * as Sentry from "@sentry/node";

/**
 * Error reporting to Sentry (ADR-043), on only when `SENTRY_DSN` is set. Free plan; only server errors
 * (5xx and crashes) are sent, never 4xx. No personal data: no cookies, headers, request bodies, query
 * strings, user identity or breadcrumbs (logs and requests that could carry names or emails).
 */
let enabled = false;

export function initErrorReporting(role: "api" | "worker"): void {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn || enabled) return;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
    release: process.env.APP_VERSION,
    serverName: role,
    // Collect nothing personal; `scrub` below is a second line of defence.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    beforeSend: scrub,
  });
  enabled = true;
}

export function reportError(err: unknown, context: Record<string, string | undefined> = {}): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    for (const [k, v] of Object.entries(context)) if (v) scope.setTag(k, v);
    Sentry.captureException(err);
  });
}

export async function flushErrorReporting(): Promise<void> {
  if (enabled) await Sentry.flush(2000);
}

/** Removes anything that could identify a person from an event before it leaves the server. */
export function scrub<E extends Sentry.ErrorEvent>(event: E): E {
  delete event.user;
  delete event.breadcrumbs;
  if (event.request) {
    const url = event.request.url?.split("?")[0];
    event.request = { method: event.request.method, url };
  }
  if (event.extra) delete event.extra;
  return event;
}
