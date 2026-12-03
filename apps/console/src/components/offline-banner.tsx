"use client";

import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";

/** Warns staff (often on patchy temple Wi-Fi) that changes cannot be saved while offline. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    setOffline(!navigator.onLine);
    const off = () => setOffline(true);
    const on = () => setOffline(false);
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, []);
  return (
    <div role="status" aria-live="polite">
      {offline && (
        <p className="border-b border-warning/40 bg-warning/10 px-4 py-2 text-center text-sm">
          {t("console.offline")}
        </p>
      )}
    </div>
  );
}
