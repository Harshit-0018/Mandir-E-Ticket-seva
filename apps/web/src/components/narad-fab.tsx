import Link from "next/link";
import { NaradIcon } from "./narad-icon";

/** The large, always-visible "Ask Narad ji" button for pages where questions are likely. */
export function NaradFab({ label, href, ariaLabel }: { label: string; href: string; ariaLabel?: string }) {
  return (
    <>
      {/* Room at the end of the page so the button never covers the last lines. */}
      <div aria-hidden="true" className="h-20 print:hidden" />
      <Link
        href={href}
        aria-label={ariaLabel}
        className="fixed right-4 bottom-4 z-40 inline-flex min-h-14 items-center gap-2 rounded-full bg-primary py-2 pr-5 pl-3 text-base font-semibold text-on-primary shadow-lg ring-4 ring-background transition-[filter] hover:brightness-95 sm:right-6 sm:bottom-6 print:hidden"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-on-primary/15">
          <NaradIcon className="size-7" />
        </span>
        {label}
      </Link>
    </>
  );
}
