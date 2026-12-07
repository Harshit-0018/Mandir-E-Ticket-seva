"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useAccount } from "@/lib/client";
import { useLocalePath, useT } from "@/lib/i18n-client";

const linkCls =
  "inline-flex min-h-11 items-center rounded-lg px-3 font-medium text-on-brand-muted hover:bg-white/10 hover:text-on-brand focus-visible:outline-accent";

export function AccountNav() {
  const t = useT();
  const lp = useLocalePath();
  // The header persists across client navigations; re-check the session on each route (e.g. after sign-in).
  const account = useAccount(usePathname());
  if (account.status === "loading") return null;
  if (account.status === "signed-out") {
    return (
      <li>
        <Link href={lp("/sign-in")} className={linkCls}>
          {t("account.signIn")}
        </Link>
      </li>
    );
  }
  return (
    <>
      <li>
        <Link href={lp("/bookings")} className={linkCls}>
          {t("account.myBookings")}
        </Link>
      </li>
      <li>
        <Link
          href={lp("/account")}
          className={linkCls}
          title={t("account.signedInAs", { email: account.email })}
        >
          {t("account.link")}
        </Link>
      </li>
      <li>
        <button
          type="button"
          className={linkCls}
          title={t("account.signedInAs", { email: account.email })}
          onClick={async () => {
            await signOut();
            window.location.assign(lp("/"));
          }}
        >
          {t("account.signOut")}
        </button>
      </li>
    </>
  );
}
