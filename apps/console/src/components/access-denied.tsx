import type { TempleRole } from "@mds/contracts";
import Link from "next/link";
import { t } from "@/lib/i18n";
import { roleHome } from "@/lib/role-home";

/** Shown instead of a page the signed-in person may not open (another temple, or outside their role). */
export function AccessDenied({
  kind,
  role,
  templeId,
}: {
  kind: "temple" | "role";
  role?: TempleRole;
  templeId?: string;
}) {
  return (
    <section
      aria-labelledby="access-denied"
      className="mx-auto mt-8 flex max-w-xl flex-col items-center gap-4 rounded-xl border border-border bg-surface px-6 py-10 text-center"
    >
      <span
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-2xl text-primary"
      >
        🔒
      </span>
      <h1 id="access-denied" className="text-2xl">
        {kind === "temple" ? t("access.templeTitle") : t("access.roleTitle")}
      </h1>
      <p className="text-text-muted">
        {kind === "temple" ? t("access.temple") : t("access.role", { role: role ? t(`role.${role}`) : "" })}
      </p>
      <Link
        href={kind === "role" && role && templeId ? roleHome(role, templeId) : "/"}
        className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-semibold text-on-primary"
      >
        {kind === "role" ? t("access.goStart") : t("access.goHome")}
      </Link>
    </section>
  );
}
