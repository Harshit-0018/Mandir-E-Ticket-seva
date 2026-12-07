"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * A header button that opens a small menu (languages, account). Closes on Escape, on a click outside and
 * after a choice; the button reports its state to screen readers.
 */
export function HeaderMenu({
  label,
  button,
  children,
  round,
}: {
  label: string;
  button: ReactNode;
  children: ReactNode;
  round?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={
          round
            ? "inline-flex size-11 items-center justify-center rounded-full border-2 border-on-brand/30 text-on-brand hover:border-accent hover:text-accent focus-visible:outline-accent aria-expanded:border-accent aria-expanded:text-accent"
            : "inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-on-brand/30 px-3.5 font-medium text-on-brand hover:border-accent focus-visible:outline-accent aria-expanded:border-accent"
        }
      >
        {button}
      </button>
      <div
        id={id}
        hidden={!open}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a,button")) setOpen(false);
        }}
        className="absolute right-0 top-full z-50 mt-2 min-w-56 overflow-hidden rounded-2xl border border-border bg-surface p-1.5 text-text shadow-lift"
      >
        {open ? children : null}
      </div>
    </div>
  );
}

export const menuItemCls =
  "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-medium text-text hover:bg-accent-soft focus-visible:outline-primary";
