import Link from "next/link";

/** Friendly empty state: a small temple drawing, one line of text and the next step. */
export function EmptyPanel({ text, action }: { text: string; action?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed border-border bg-surface px-6 py-10 text-center">
      <svg
        aria-hidden="true"
        width="88"
        height="88"
        viewBox="0 0 88 88"
        fill="none"
        className="text-accent"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      >
        <circle cx="44" cy="44" r="42" className="fill-accent-soft" stroke="none" />
        <path d="M44 14v6M32 70V44l12-18 12 18v26M20 70V54l12-10M68 70V54l-12-10M14 70h60M40 70v-8a4 4 0 0 1 8 0v8" />
      </svg>
      <p className="max-w-md text-lg">{text}</p>
      {action && (
        <Link
          href={action.href}
          className="inline-flex min-h-12 items-center rounded-xl bg-primary px-6 font-semibold text-on-primary hover:brightness-95"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
