import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from "react";
import { cx } from "./cx";

interface FieldChrome {
  label: string;
  help?: ReactNode;
  error?: string | null;
}

const control =
  "w-full min-h-12 rounded-md border bg-surface px-3 text-base text-text placeholder:text-text-muted " +
  "focus:border-primary focus:outline-none focus-visible:outline-3 focus-visible:outline-focus-ring";

function Chrome({ id, label, help, error, children }: FieldChrome & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {help && !error && (
        <p id={`${id}-help`} className="text-sm text-text-muted">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  help,
  error,
  className,
  ...rest
}: FieldChrome & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Chrome id={id} label={label} help={help} error={error}>
      <input
        id={id}
        {...rest}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : help ? `${id}-help` : undefined}
        className={cx(control, error ? "border-danger" : "border-border", className)}
      />
    </Chrome>
  );
}

export function SelectField({
  label,
  help,
  error,
  className,
  children,
  ...rest
}: FieldChrome & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Chrome id={id} label={label} help={help} error={error}>
      <select
        id={id}
        {...rest}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : help ? `${id}-help` : undefined}
        className={cx(control, error ? "border-danger" : "border-border", className)}
      >
        {children}
      </select>
    </Chrome>
  );
}

export function TextAreaField({
  label,
  help,
  error,
  className,
  rows = 4,
  ...rest
}: FieldChrome & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Chrome id={id} label={label} help={help} error={error}>
      <textarea
        id={id}
        rows={rows}
        {...rest}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : help ? `${id}-help` : undefined}
        className={cx(control, "py-2 leading-relaxed", error ? "border-danger" : "border-border", className)}
      />
    </Chrome>
  );
}
