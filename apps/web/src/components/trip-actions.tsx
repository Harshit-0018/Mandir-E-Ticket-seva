"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n-client";

export function TripActions({ path }: { path: string }) {
  const t = useT();
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const url = () => new URL(path, window.location.origin).href;
  const style =
    "inline-flex min-h-12 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-semibold hover:border-primary";
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button
        className={style}
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url());
            setCopied(true);
          } catch {
            setLink(url());
          }
        }}
      >
        <span role="status">{t(copied ? "trip.smart.copied" : "trip.smart.copy")}</span>
      </button>
      <button
        className={style}
        type="button"
        onClick={() =>
          window.open("https://wa.me/?text=" + encodeURIComponent(url()), "_blank", "noopener,noreferrer")
        }
      >
        {t("trip.smart.share")}
      </button>
      <button className={style} type="button" onClick={() => window.print()}>
        {t("trip.smart.save")}
      </button>
      <button type="button" className={style} onClick={() => window.location.reload()}>
        {t("trip.smart.refresh")}
      </button>
      {link && (
        <input
          className="min-h-12 w-full rounded-md border border-border bg-surface px-3"
          readOnly
          value={link}
          aria-label={t("trip.smart.copy")}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}
