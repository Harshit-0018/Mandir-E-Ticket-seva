import Link from "next/link";
import { AccountNav } from "@/components/account-nav";
import { t } from "@/lib/i18n";

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-serif text-lg font-semibold text-text">
          <span aria-hidden="true" className="text-primary">
            ॐ
          </span>
          Mandir Darshan Seva
        </Link>
        <nav aria-label="Main">
          <ul className="flex items-center gap-1">
            <li>
              <Link
                href="/temples"
                className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-text hover:bg-surface-muted"
              >
                {t("web.navTemples")}
              </Link>
            </li>
            <AccountNav />
          </ul>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-text-muted sm:px-6">
        <p className="font-medium text-text">{t("web.footerRights")}</p>
        <p>{t("web.tagline")}</p>
        <p>{t("web.footerHonesty")}</p>
      </div>
    </footer>
  );
}
