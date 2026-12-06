"use client";

import { Alert, Button } from "@mds/ui-web";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { t } from "@/lib/i18n";

export default function ConsoleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Reported only when error reporting is configured (ADR-043).
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-20">
      <h1 className="text-2xl font-semibold">{t("console.errorTitle")}</h1>
      <Alert tone="error">{t("console.errorBody")}</Alert>
      <div className="flex flex-wrap gap-3">
        <Button onClick={reset}>{t("common.retry")}</Button>
        <a
          href="/"
          className="inline-flex min-h-12 items-center rounded-md border border-border px-5 font-medium"
        >
          {t("console.goHome")}
        </a>
      </div>
    </main>
  );
}
