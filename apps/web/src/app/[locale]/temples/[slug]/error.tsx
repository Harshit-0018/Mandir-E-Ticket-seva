"use client";

import { Alert, Button } from "@mds/ui-web";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { useT } from "@/lib/i18n-client";

export default function TempleError({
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
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-20 sm:px-6">
      <Alert tone="error">{t("web.apiUnavailable")}</Alert>
      <Button variant="secondary" onClick={reset} className="w-fit">
        {t("web.retry")}
      </Button>
    </div>
  );
}
