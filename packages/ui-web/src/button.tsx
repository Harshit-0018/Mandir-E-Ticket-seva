import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";
import { Spinner } from "./spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const styles: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover border border-transparent",
  secondary: "bg-surface text-text border border-border hover:border-text/40 hover:bg-surface-muted",
  ghost: "bg-transparent text-text border border-transparent hover:bg-surface-muted",
  danger: "bg-surface text-danger border border-danger/40 hover:bg-danger/5",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  size?: "md" | "sm";
}

export function Button({
  variant = "primary",
  loading,
  size = "md",
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-[border-color,background-color] duration-150",
        "disabled:cursor-not-allowed disabled:opacity-60",
        size === "md" ? "min-h-12 px-5 text-base" : "min-h-10 px-3 text-sm",
        styles[variant],
        className,
      )}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}
