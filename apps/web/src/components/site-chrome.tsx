import Link from "next/link";
import { AccountNav } from "@/components/account-nav";
import { LanguageSwitch } from "@/components/language-switch";
import { MainNav } from "@/components/main-nav";
import { getI18n } from "@/lib/i18n";

export async function SiteHeader() {
  const { t, lp } = await getI18n();
  return (
    <header className="sticky top-0 z-40 bg-brand text-on-brand shadow-card">
      <div className="mx-auto flex w-full max-w-[96rem] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6 lg:px-10">
        <Link
          href={lp("/")}
          className="mr-auto flex min-h-11 items-center gap-2.5 font-serif text-xl font-bold text-on-brand focus-visible:outline-accent"
        >
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-xl bg-accent text-on-accent"
          >
            <svg width="20" height="20" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 2v3M7 20V11l4-6 4 6v9M3 20h16" />
            </svg>
          </span>
          {t("common.productName")}
        </Link>
        <nav aria-label={t("web.mainNav")} className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <MainNav />
          <div className="flex items-center gap-2">
            <LanguageSwitch />
            <AccountNav />
          </div>
        </nav>
      </div>
    </header>
  );
}

/** Contact address for questions and data-protection grievances; shown only when configured. */
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export async function SiteFooter() {
  const { t, lp } = await getI18n();
  const link = "underline-offset-4 hover:text-on-brand hover:underline focus-visible:outline-accent";
  return (
    <footer className="mt-16 bg-brand text-on-brand-muted">
      <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-3 px-4 py-8 text-sm sm:px-6 lg:px-10">
        <p className="font-serif text-xl font-bold text-on-brand">{t("web.footerRights")}</p>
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
              <Link href={lp("/for-temples")} className={link}>
                {t("forTemples.nav")}
              </Link>
            </li>
            <li>
              <Link href={lp("/festivals")} className={link}>
                {t("web.navFestivals")}
              </Link>
            </li>
            <li>
              <Link href={lp("/trip-planner")} className={link}>
                {t("trip.nav")}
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
