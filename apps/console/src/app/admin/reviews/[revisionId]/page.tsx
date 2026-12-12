"use client";

import type { ContentState } from "@mds/contracts";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner, TextAreaField } from "@mds/ui-web";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { diffDocuments } from "@/lib/content-model";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function Review() {
  const { revisionId } = useParams<{ revisionId: string }>();
  const [state, setState] = useState<ContentState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);

  useEffect(() => {
    void (async () => {
      const { data, error: err } = await api.GET("/v1/admin/content/reviews/{revisionId}", {
        params: { path: { revisionId } },
      });
      if (data) setState(data);
      else setError(problemMessage(err));
    })();
  }, [revisionId]);

  const pending =
    state?.working?.id === revisionId && state.working.status === "IN_REVIEW" ? state.working : null;
  const changes = useMemo(
    () => (pending ? diffDocuments(state?.published?.document, pending.document) : []),
    [pending, state?.published?.document],
  );

  async function decide(decision: "approve" | "reject") {
    setBusy(decision);
    setError(null);
    try {
      const { data, error: err } = await api.POST("/v1/admin/content/reviews/{revisionId}", {
        params: { path: { revisionId } },
        body: { decision, ...(comment.trim() ? { comment: comment.trim() } : {}) },
      });
      if (data) {
        setState(data);
        setNotice(decision === "approve" ? t("review.approved") : t("review.rejectedDone"));
      } else setError(problemMessage(err));
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(null);
    }
  }

  if (!state) return error ? <Alert tone="error">{error}</Alert> : <Spinner label={t("common.loading")} />;

  return (
    <>
      <Link
        href="/admin/reviews"
        className="text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        ← {t("review.back")}
      </Link>
      <PageHeader title={`${t("review.title")}: ${state.templeName}`} />
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {!pending ? (
        !notice && <Alert tone="info">{t("review.notInReview")}</Alert>
      ) : (
        <>
          <Card className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={state.published ? "neutral" : "info"}>
                {state.published ? t("review.update") : t("review.firstPublication")}
              </Badge>
              {state.bookingMode === "DEMO" && <Badge tone="warning">DEMO</Badge>}
            </div>
            <p className="text-sm text-text-muted">
              {t("review.submittedBy", {
                email: pending.authorEmail ?? "—",
                date: pending.submittedAt ? dateFmt.format(new Date(pending.submittedAt)) : "—",
              })}
            </p>
          </Card>

          <section aria-labelledby="changes-heading" className="flex flex-col gap-3">
            <h2 id="changes-heading" className="text-lg font-semibold">
              {t("review.changes")} ({changes.length})
            </h2>
            {changes.length === 0 ? (
              <EmptyState>{t("review.noChanges")}</EmptyState>
            ) : (
              <div
                className="relative overflow-x-auto rounded-lg border border-border bg-surface"
                tabIndex={0}
              >
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <thead className="bg-surface-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2">
                        {t("review.field")}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t("review.before")}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t("review.after")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((c) => (
                      <tr key={c.path} className="border-t border-border align-top">
                        <th scope="row" className="px-3 py-2 font-mono text-xs font-normal">
                          {c.path}
                        </th>
                        <td className="whitespace-pre-line px-3 py-2 text-text-muted">
                          {c.before ? <del className="decoration-danger/60">{c.before}</del> : "—"}
                        </td>
                        <td className="whitespace-pre-line px-3 py-2">
                          {c.after ? <ins className="no-underline">{c.after}</ins> : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <Card className="flex flex-col gap-4">
            <TextAreaField
              label={t("review.comment")}
              help={t("review.commentHelp")}
              value={comment}
              maxLength={2000}
              onChange={(e) => setComment(e.target.value)}
            />
            <div className="flex flex-wrap gap-3">
              <Button
                loading={busy === "approve"}
                disabled={busy !== null}
                onClick={() => void decide("approve")}
              >
                {t("review.approve")}
              </Button>
              <Button
                variant="danger"
                loading={busy === "reject"}
                disabled={busy !== null}
                onClick={() => void decide("reject")}
              >
                {t("review.reject")}
              </Button>
            </div>
          </Card>
        </>
      )}
    </>
  );
}

export default function ReviewPage() {
  return (
    <AppShell>
      <Review />
    </AppShell>
  );
}
