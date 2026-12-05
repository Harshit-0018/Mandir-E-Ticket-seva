/**
 * Narad ji's mark: a simple veena (his instrument) inside a circle. We do not draw the sage himself, out of
 * respect and to avoid depicting a revered figure.
 */
export function NaradIcon({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="15" fill="currentColor" opacity="0.12" />
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M8 24 L24 8" />
        <path d="M9.5 25.5 L25.5 9.5" opacity="0.55" />
      </g>
      <circle cx="9" cy="23" r="4" fill="currentColor" />
      <circle cx="23.5" cy="8.5" r="2.6" fill="currentColor" opacity="0.8" />
      <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
        <path d="M13 17.5 l1.5 1.5 M16 14.5 l1.5 1.5 M19 11.5 l1.5 1.5" />
      </g>
    </svg>
  );
}
