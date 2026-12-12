"use client";

import type { AuditEntry, AuditPage } from "@mds/contracts";
import { Alert, Button, EmptyState, Spinner } from "@mds/ui-web";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { problemMessage } from "@/lib/errors";

const fmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function Details({ e }: { e: AuditEntry }) {
  const show = e.after ?? e.before;
  if (!show) return <span className="text-text-muted">{t("common.none")}</span>;
  return (
    <code className="block max-w-md truncate text-xs text-text-muted" title={JSON.stringify(show)}>
      {Object.entries(show)
        .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
        .join(" · ")}
    </code>
  );
}

/** Cursor-paged audit log. `load` fetches one page given an optional cursor. */
export function AuditTable({
  load,
}: {
  load: (cursor?: string) => Promise<{ data?: AuditPage; error?: unknown }>;
}) {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (c?: string) => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: err } = await load(c);
        if (!data) return setError(problemMessage(err));
        setItems((prev) => (c ? [...prev, ...data.items] : data.items));
        setCursor(data.nextCursor);
      } catch {
        setError(t("common.networkError"));
      } finally {
        setLoading(false);
      }
    },
    [load],
  );

  useEffect(() => {
    void fetchPage();
  }, [fetchPage]);

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="error">{error}</Alert>}
      {!loading && items.length === 0 && !error && <EmptyState>{t("audit.empty")}</EmptyState>}
      {items.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border border-border bg-surface" tabIndex={0}>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted text-text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("audit.when")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("audit.who")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("audit.action")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("audit.details")}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id} className="border-b border-border last:border-0">
                  <td className="whitespace-nowrap px-4 py-3">
                    <time dateTime={e.at}>{fmt.format(new Date(e.at))}</time>
                  </td>
                  <td className="px-4 py-3">{e.actorEmail ?? t("audit.system")}</td>
                  <td className="px-4 py-3 font-mono text-xs">{e.action}</td>
                  <td className="px-4 py-3">
                    <Details e={e} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {loading && <Spinner label={t("common.loading")} />}
      {cursor && !loading && (
        <div>
          <Button variant="secondary" onClick={() => void fetchPage(cursor)}>
            {t("common.loadMore")}
          </Button>
        </div>
      )}
    </div>
  );
}
