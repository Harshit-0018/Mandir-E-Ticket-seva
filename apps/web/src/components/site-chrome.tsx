import Link from "next/link";
import { AccountNav } from "@/components/account-nav";
import { LanguageSwitch } from "@/components/language-switch";
import { NaradIcon } from "@/components/narad-icon";
import { getI18n } from "@/lib/i18n";

export async function SiteHeader() {
  const { t, lp } = await getI18n();
  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
        <Link href={lp("/")} className="flex items-center gap-2 font-serif text-lg font-semibold text-text">
          <span aria-hidden="true" className="text-primary">
            ॐ
          </span>
          {t("common.productName")}
        </Link>
        <nav aria-label={t("web.mainNav")}>
          <ul className="flex flex-wrap items-center gap-1">
            <li>
              <Link
                href={lp("/temples")}
                className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-text hover:bg-surface-muted"
              >
                {t("web.navTemples")}
              </Link>
            </li>
            <li>
              <Link
                href={lp("/festivals")}
                className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-text hover:bg-surface-muted"
              >
                {t("web.navFestivals")}
              </Link>
            </li>
            <li>
              <Link
                href={lp("/narad")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 font-medium text-primary hover:bg-primary/5"
              >
                <NaradIcon className="size-5" />
                {t("web.navNarad")}
              </Link>
            </li>
            <AccountNav />
            <li>
              <LanguageSwitch />
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

/** Contact address for questions and data-protection grievances; shown only when configured. */
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export async function SiteFooter() {
  const { t, lp } = await getI18n();
  const link = "underline-offset-4 hover:text-text hover:underline";
  return (
    <footer className="mt-16 border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-text-muted sm:px-6">
        <p className="font-medium text-text">{t("web.footerRights")}</p>
        <p>{t("web.tagline")}</p>
        <p>{t("web.footerHonesty")}</p>
        <nav aria-label={t("footer.nav")}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            <li>
              <Link href={lp("/about")} className={link}>
                {t("footer.about")}
              </Link>
            </li>
            <li>
              <Link href={lp("/festivals")} className={link}>
                {t("web.navFestivals")}
              </Link>
            </li>
            <li>
              <Link href={lp("/narad")} className={link}>
                {t("web.navNarad")}
              </Link>
            </li>
            <li>
              <Link href={lp("/privacy")} className={link}>
                {t("footer.privacy")}
              </Link>
            </li>
            <li>
              <Link href={lp("/terms")} className={link}>
                {t("footer.terms")}
              </Link>
            </li>
            {CONTACT_EMAIL && (
              <li>
                <a href={`mailto:${CONTACT_EMAIL}`} className={link}>
                  {t("footer.contact", { email: CONTACT_EMAIL })}
                </a>
              </li>
            )}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
