"use client";

import { Alert, Button } from "@mds/ui-web";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { useLocalePath, useT } from "@/lib/i18n-client";

/** Any unexpected failure on a page: say so plainly, offer a retry and a way home. */
export default function PageError({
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
  const t = useT();
  const lp = useLocalePath();
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-20 sm:px-6">
      <h1 className="font-serif text-3xl font-bold sm:text-4xl">{t("web.errorTitle")}</h1>
      <Alert tone="error">{t("web.errorBody")}</Alert>
      <div className="flex flex-wrap gap-3">
        <Button onClick={reset}>{t("web.retry")}</Button>
        <a
          href={lp("/")}
          className="inline-flex min-h-12 items-center rounded-md border border-border px-5 font-medium hover:bg-surface-muted"
        >
          {t("web.goHome")}
        </a>
      </div>
    </div>
  );
}
