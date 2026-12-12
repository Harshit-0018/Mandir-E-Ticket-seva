import Link from "next/link";
import type { ReactNode } from "react";

/** Page opening: optional breadcrumb trail, eyebrow, serif title and a short introduction. */
export function PageIntro({
  title,
  eyebrow,
  intro,
  crumbs,
  crumbsLabel,
  children,
}: {
  title: ReactNode;
  eyebrow?: string;
  intro?: ReactNode;
  crumbs?: { href: string; label: string }[];
  crumbsLabel?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label={crumbsLabel} className="text-sm text-text-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            {crumbs.map((c) => (
              <li key={c.href} className="flex items-center gap-1.5">
                <Link href={c.href} className="underline-offset-4 hover:text-text hover:underline">
                  {c.label}
                </Link>
                <span aria-hidden="true">/</span>
              </li>
            ))}
          </ol>
        </nav>
      )}
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className="display-title text-4xl leading-tight sm:text-5xl">{title}</h1>
      {intro && <div className="max-w-3xl text-lg leading-relaxed text-text-muted">{intro}</div>}
      {children}
    </header>
  );
}
