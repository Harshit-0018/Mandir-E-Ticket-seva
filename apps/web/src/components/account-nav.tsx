"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useAccount } from "@/lib/client";
import { t } from "@/lib/i18n";

const linkCls =
  "inline-flex min-h-11 items-center rounded-md px-3 font-medium text-text hover:bg-surface-muted";

export function AccountNav() {
  // The header persists across client navigations; re-check the session on each route (e.g. after sign-in).
  const account = useAccount(usePathname());
  if (account.status === "loading") return null;
  if (account.status === "signed-out") {
    return (
      <li>
        <Link href="/sign-in" className={linkCls}>
          {t("account.signIn")}
        </Link>
      </li>
    );
  }
  return (
    <>
      <li>
        <Link href="/bookings" className={linkCls}>
          {t("account.myBookings")}
        </Link>
      </li>
      <li>
        <button
          type="button"
          className={linkCls}
          title={t("account.signedInAs", { email: account.email })}
          onClick={async () => {
            await signOut();
            window.location.assign("/");
          }}
        >
          {t("account.signOut")}
        </button>
      </li>
    </>
  );
}
