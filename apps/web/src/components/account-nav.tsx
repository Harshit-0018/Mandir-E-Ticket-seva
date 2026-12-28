"use client";
import { maskAccountEmail } from "@mds/contracts";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeaderMenu, menuItemCls } from "@/components/header-menu";
import { signOut, useAccount } from "@/lib/client";
import { useLocalePath, useT } from "@/lib/i18n-client";

function PersonIcon() {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}

/** Round account button: sign in, or account details and sign out. */
export function AccountNav() {
  const t = useT();
  const lp = useLocalePath();
  // The header persists across client navigations; re-check the session on each route (e.g. after sign-in).
  const account = useAccount(usePathname());
  return (
    <HeaderMenu label={t("account.link")} button={<PersonIcon />} round>
      <Link href={lp("/my-yatra")} className={menuItemCls}>
        {t("yatra.title")}
      </Link>
      {account.status === "signed-in" ? (
        <>
          <p className="px-3 pb-2 pt-1.5 text-sm text-text-muted">
            {t("account.signedInAs", { email: maskAccountEmail(account.email) })}
          </p>
          <Link href={lp("/account")} className={menuItemCls}>
            {t("account.link")}
          </Link>
          <Link href={lp("/bookings")} className={menuItemCls}>
            {t("account.myBookings")}
          </Link>
          <button
            type="button"
            className={`${menuItemCls} text-danger`}
            onClick={async () => {
              await signOut();
              window.location.assign(lp("/"));
            }}
          >
            {t("account.signOut")}
          </button>
        </>
      ) : (
        <Link href={lp("/sign-in")} className={menuItemCls}>
          {t("account.signIn")}
        </Link>
      )}
    </HeaderMenu>
  );
}
