import Link from "next/link";
import { TempleMark } from "@/components/temple-mark";

/** Empty state: a quiet temple drawing, one line of text and the next step. */
export function EmptyPanel({ text, action }: { text: string; action?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-surface-muted">
        <TempleMark size={34} className="text-primary" />
      </span>
      <p className="max-w-md text-lg">{text}</p>
      {action && (
        <Link
          href={action.href}
          className="inline-flex min-h-12 items-center rounded-md bg-primary px-6 font-semibold text-on-primary hover:bg-primary-hover"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
