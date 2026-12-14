import type { ReactNode } from "react";
import { cx } from "./cx";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-lg border border-border bg-surface p-5 sm:p-6", className)}>
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  help,
  helpLabel = "How this works",
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Explanation kept out of the way behind a "How this works" toggle. */
  help?: ReactNode;
  helpLabel?: string;
}) {
  return (
    <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl leading-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="text-text-muted">{subtitle}</p>}
        {help && <HowItWorks label={helpLabel}>{help}</HowItWorks>}
      </div>
      {actions}
    </header>
  );
}

/** A small "ⓘ How this works" toggle: the explanation is one tap away instead of always on screen. */
export function HowItWorks({
  label = "How this works",
  children,
  className,
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={`group ${className ?? ""}`}>
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium text-text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className="inline-flex size-5 items-center justify-center rounded-full border border-current text-xs font-semibold"
        >
          i
        </span>
        {label}
        <span aria-hidden="true" className="text-xs transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="mt-1 max-w-prose text-sm text-text-muted">{children}</div>
    </details>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "info" | "success" | "warning";
}) {
  const map = {
    neutral: "border-border text-text-muted",
    info: "border-info/40 text-info",
    success: "border-success/40 text-success",
    warning: "border-warning/40 text-warning",
  };
  return (
    <span
      className={cx("inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium", map[tone])}
    >
      {children}
    </span>
  );
}

/**
 * Nothing to show yet. With a title it explains what to do next and can offer the action that fills it
 * (a link or button passed as `action`).
 */
export function EmptyState({
  children,
  title,
  action,
}: {
  children: ReactNode;
  title?: string;
  action?: ReactNode;
}) {
  if (!title && !action)
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-text-muted">
        {children}
      </p>
    );
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center">
      {title && <p className="font-semibold text-text">{title}</p>}
      <p className="max-w-prose text-sm text-text-muted">{children}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
