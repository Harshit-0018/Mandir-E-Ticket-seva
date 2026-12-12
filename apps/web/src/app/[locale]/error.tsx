"use client";

import { Alert, Button } from "@mds/ui-web";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { TempleMark } from "@/components/temple-mark";
import { useLocalePath, useT } from "@/lib/i18n-client";
import { ui } from "@/lib/ui";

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
    <div className="container-page flex max-w-2xl flex-col items-center gap-5 py-20 text-center sm:py-28">
      <span className="flex size-20 items-center justify-center rounded-full border border-border bg-surface">
        <TempleMark size={40} />
      </span>
      <h1 className="display-title text-4xl leading-tight sm:text-5xl">{t("web.errorTitle")}</h1>
      <Alert tone="error">{t("web.errorBody")}</Alert>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>{t("web.retry")}</Button>
        <a href={lp("/")} className={ui.btnSecondary}>
          {t("web.goHome")}
        </a>
      </div>
    </div>
  );
}
