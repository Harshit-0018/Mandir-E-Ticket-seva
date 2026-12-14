"use client";

import type { ReviewQueue } from "@mds/contracts";
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from "@mds/ui-web";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function Reviews() {
  const [data, setData] = useState<ReviewQueue | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data: d, error: err } = await api.GET("/v1/admin/content/reviews");
      if (d) setData(d);
      else setError(problemMessage(err));
    })();
  }, []);

  return (
    <>
      <PageHeader title={t("review.title")} help={t("review.subtitle")} helpLabel={t("console.howItWorks")} />
      {error && <Alert tone="error">{error}</Alert>}
      {!data && !error && <Spinner label={t("common.loading")} />}
      {data && data.items.length === 0 && <EmptyState>{t("review.empty")}</EmptyState>}
      {data && data.items.length > 0 && (
        <ul className="flex flex-col gap-3">
          {data.items.map((item) => (
            <li key={item.revisionId}>
              <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{item.templeName}</h2>
                    <Badge tone={item.isFirstPublication ? "info" : "neutral"}>
                      {item.isFirstPublication ? t("review.firstPublication") : t("review.update")}
                    </Badge>
                    {item.bookingMode === "DEMO" && <Badge tone="warning">DEMO</Badge>}
                  </div>
                  <p className="text-sm text-text-muted">
                    {t("review.submittedBy", {
                      email: item.authorEmail ?? "—",
                      date: dateFmt.format(new Date(item.submittedAt)),
                    })}
                  </p>
                </div>
                <Link
                  href={`/admin/reviews/${item.revisionId}`}
                  aria-label={`${t("review.open")}: ${item.templeName}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 font-medium text-on-primary hover:bg-primary-hover"
                >
                  {t("review.open")}
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function ReviewsPage() {
  return (
    <AppShell>
      <Reviews />
    </AppShell>
  );
}
