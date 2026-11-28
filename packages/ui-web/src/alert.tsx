import type { ReactNode } from "react";
import { cx } from "./cx";

type Tone = "info" | "success" | "error";

const tones: Record<Tone, { box: string; icon: string; label: string }> = {
  info: { box: "border-info/30 bg-info/5", icon: "ℹ", label: "Information" },
  success: { box: "border-success/30 bg-success/5", icon: "✓", label: "Success" },
  error: { box: "border-danger/30 bg-danger/5", icon: "!", label: "Error" },
};

/** Status message. Errors use role="alert"; others are polite status updates. Never colour-only. */
export function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  const t = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx("flex items-start gap-3 rounded-md border px-4 py-3 text-sm", t.box, className)}
    >
      <span aria-hidden="true" className="mt-0.5 font-bold">
        {t.icon}
      </span>
      <span className="sr-only">{t.label}: </span>
      <div className="flex-1">{children}</div>
    </div>
  );
}
