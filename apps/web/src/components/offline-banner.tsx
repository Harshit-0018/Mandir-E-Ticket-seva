"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n-client";

/** Tells people when their connection drops (common at crowded temples) and when it returns. */
export function OfflineBanner() {
  const t = useT();
  const [state, setState] = useState<"online" | "offline" | "restored">("online");
  useEffect(() => {
    if (!navigator.onLine) setState("offline");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = () => setState("offline");
    const on = () => {
      setState("restored");
      clearTimeout(timer);
      timer = setTimeout(() => setState("online"), 4000);
    };
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div role="status" aria-live="polite">
      {state !== "online" && (
        <p
          className={
            state === "offline"
              ? "border-b border-warning/40 bg-warning/10 px-4 py-2 text-center text-sm text-text"
              : "border-b border-success/40 bg-success/10 px-4 py-2 text-center text-sm text-text"
          }
        >
          {state === "offline" ? t("web.offline") : t("web.backOnline")}
        </p>
      )}
    </div>
  );
}
