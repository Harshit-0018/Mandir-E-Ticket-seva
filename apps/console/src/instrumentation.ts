import * as Sentry from "@sentry/nextjs";

// Server rendering errors (ADR-043); does nothing without a DSN.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { SENTRY_DSN, SENTRY_OPTIONS } = await import("./lib/error-reporting");
    if (SENTRY_DSN) Sentry.init(SENTRY_OPTIONS);
  }
}

export const onRequestError = Sentry.captureRequestError;
