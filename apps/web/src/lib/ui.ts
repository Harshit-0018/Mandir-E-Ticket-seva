/**
 * Shared class names for the website's controls (design system v2 "Heritage"), so every page draws its
 * fields, buttons, chips and panels the same way. Colours come from tokens only.
 */
export const ui = {
  /** Text input, select and textarea. */
  field:
    "min-h-12 w-full rounded-md border border-border bg-surface px-3 text-base text-text placeholder:text-text-muted focus:border-primary focus:outline-none disabled:opacity-60",
  label: "text-sm font-medium text-text",
  hint: "text-sm text-text-muted",
  /** Main action: maroon fill. */
  btnPrimary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-primary px-5 font-semibold text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60",
  /** Second action: outlined. */
  btnSecondary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-border bg-surface px-5 font-semibold text-text transition-colors hover:border-text/40 disabled:cursor-not-allowed disabled:opacity-60",
  /** Outlined in the primary colour (e.g. "Ask Narad ji"). */
  btnOutline:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-primary px-5 font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary",
  /** Destructive action. */
  btnDanger:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-danger px-5 font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60",
  /** Text link in the primary colour. */
  link: "font-medium text-primary underline-offset-4 hover:underline",
  /** Filter chip; the chosen one is filled (aria-current or aria-pressed). */
  chip: "inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:border-primary/60 aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-on-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary",
  /** Plain bordered panel. */
  panel: "rounded-lg border border-border bg-surface p-5 sm:p-6",
  /** Quiet tinted panel. */
  panelMuted: "rounded-lg border border-border bg-surface-muted p-5 sm:p-6",
  /** Segmented control item (grid/list, tabs on small surfaces). */
  segment:
    "inline-flex min-h-10 items-center rounded-md px-3 text-sm font-semibold text-text-muted hover:text-text aria-[current=page]:bg-text aria-[current=page]:text-background",
  /** Underlined tab (temple sections, booking lists). */
  tab: "relative inline-flex min-h-12 items-center whitespace-nowrap px-1 font-medium text-text-muted transition-colors hover:text-text aria-[current=page]:text-primary aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:-bottom-px aria-[current=page]:after:h-0.5 aria-[current=page]:after:bg-primary",
} as const;
