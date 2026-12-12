/** Line drawing of a temple, used for the wordmark and for temples without a photo. Decorative. */
export function TempleMark({ size = 30, className = "text-primary" }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={`shrink-0 ${className}`}
    >
      <path d="M16 3v3.5M10.5 28V15.5L16 7l5.5 8.5V28M5 28h22M13.5 28v-4.5a2.5 2.5 0 0 1 5 0V28" />
      <path d="M8 28v-6l2.5-3M24 28v-6l-2.5-3" />
    </svg>
  );
}
