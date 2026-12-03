"use client";

import { Alert, Button } from "@mds/ui-web";
import { useT } from "@/lib/i18n-client";

export default function TempleError({ reset }: { reset: () => void }) {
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
