import * as Sentry from "@sentry/nextjs";
import { SENTRY_DSN, SENTRY_OPTIONS } from "./lib/error-reporting";

// Browser errors (ADR-043); does nothing without a DSN.
if (SENTRY_DSN) Sentry.init(SENTRY_OPTIONS);
