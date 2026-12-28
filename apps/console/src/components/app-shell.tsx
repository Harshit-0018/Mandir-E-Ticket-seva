"use client";
import { maskAccountEmail } from "@mds/contracts";

import { platformRolesAllow, templeRoleAllows } from "@mds/contracts";
import { Alert, cx, Spinner } from "@mds/ui-web";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { AccessDenied } from "@/components/access-denied";
import { InstallApp } from "@/components/install-app";
import { discardGateLists } from "@/lib/offline-gate";
import { signOut } from "@/lib/auth";
import { type ConsoleTheme } from "@/lib/console-theme";
import { applyCollapsed, applySidebarWidth, applyTheme, currentTheme, SIDEBAR } from "@/lib/shell-prefs";
import { pageAllowed, roleHome } from "@/lib/role-home";
import { t } from "@/lib/i18n";
import { useRequiredMe, useSession } from "@/lib/session";

const ICONS: Record<string, string> = {
  home: "M4 11l8-7 8 7M6 9.5V20h12V9.5",
  today: "M4 13a8 8 0 1 1 16 0M12 13l4-4M7 17h10",
  scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8h3v3H8zM13 13h3v3h-3zM13 8h3M8 13v3",
  crowd: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 11a2.5 2.5 0 1 0 0-5M17 14a5 5 0 0 1 4 6",
  bookings: "M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM14 7v12",
  schedule: "M5 5h14v15H5zM5 9h14M9 3v4M15 3v4",
  announcements: "M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6",
  content: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  members: "M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 20a6 6 0 0 1 12 0M18 8v6M15 11h6",
  reports: "M5 20V10M10 20V4M15 20v-7M20 20v-4",
  audit: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h4",
  temples: "M12 3v2M8 20V11l4-5 4 5v9M4 20h16",
  reviews: "M5 5h14v14H5zM8 12l3 3 5-6",
  requests: "M4 6h16v12H4zM4 7l8 6 8-6",
  shield: "M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z",
  system: "M3 12h4l2-6 4 12 2-6h6",
};

function NavIcon({ name }: { name: string }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={ICONS[name] ?? ""} />
    </svg>
  );
}

function NavLink({ href, icon, children }: { href: string; icon: string; children: string }) {
  const pathname = usePathname();
  const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={children}
      className={cx(
        "group relative flex min-h-10 items-center gap-3 rounded-md px-3 text-[0.94rem] font-medium transition-colors",
        "lg:collapsed:justify-center lg:collapsed:px-0",
        active
          ? "bg-primary/12 text-text before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-primary"
          : "text-text-muted hover:bg-surface hover:text-text",
      )}
    >
      <span className={cx(active ? "text-primary" : "text-text-muted group-hover:text-text")}>
        <NavIcon name={icon} />
      </span>
      <span className="truncate lg:collapsed:sr-only">{children}</span>
    </Link>
  );
}

/** A menu section: its heading is bold, in the brand colour and followed by a rule, so it never reads as a link. */
function NavGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = `nav-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-0.5">
      <p
        id={id}
        className="flex items-center gap-2 px-3 pb-1.5 text-[0.7rem] font-bold tracking-[0.14em] text-primary uppercase lg:collapsed:px-2"
      >
        <span className="lg:collapsed:sr-only">{title}</span>
        <span aria-hidden="true" className="h-px flex-1 bg-primary/25" />
      </p>
      {children}
    </div>
  );
}

function Mark() {
  return (
    <svg
      aria-hidden="true"
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className="shrink-0 text-primary"
    >
      <path d="M16 3v3.5M10.5 28V15.5L16 7l5.5 8.5V28M5 28h22M13.5 28v-4.5a2.5 2.5 0 0 1 5 0V28" />
      <path d="M8 28v-6l2.5-3M24 28v-6l-2.5-3" />
    </svg>
  );
}

/** Authenticated console layout: header, temple switcher, section navigation. */
export function AppShell({ children }: { children: ReactNode }) {
  const me = useRequiredMe();
  const { state, refresh } = useSession();
  const router = useRouter();
  const params = useParams<{ templeId?: string }>();
  const templeId = params.templeId;
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const width = useSidebarWidth();
  const [openedAt, setOpenedAt] = useState(pathname);
  // A new page closes the small-screen menu (state adjusted during render, as React recommends).
  if (menuOpen && openedAt !== pathname) setMenuOpen(false);

  if (state.status === "error") {
    return (
      <main className="mx-auto max-w-xl p-6">
        <Alert tone="error">
          {t("common.networkError")}{" "}
          <button className="underline" onClick={() => void refresh()}>
            {t("common.retry")}
          </button>
        </Alert>
      </main>
    );
  }
  if (!me) {
    return (
      <main className="flex min-h-dvh items-center justify-center text-text-muted">
        <Spinner label={t("common.loading")} />
      </main>
    );
  }

  const current = me.memberships.find((m) => m.templeId === templeId);
  const isPlatform = platformRolesAllow(me.platformRoles, "platform.temples.read");

  // Each role sees only the sections it can use, grouped by what staff do: today's work, managing the
  // temple, and records. A gate volunteer sees just Today, Crowd and Scan passes.
  const can = (p: Parameters<typeof templeRoleAllows>[1]) => !!current && templeRoleAllows(current.role, p);
  const base = current ? `/temples/${current.templeId}` : "";
  const todayLinks = current && (
    <>
      {can("crowd.read") && (
        <NavLink href={`${base}/today`} icon="today">
          {t("nav.operations")}
        </NavLink>
      )}
      {current.bookingMode === "DEMO" && can("checkin.perform") && (
        <NavLink href={`${base}/queue`} icon="today">
          {t("trip.queue.title")}
        </NavLink>
      )}
      {can("checkin.perform") && (
        <NavLink href={`${base}/scan`} icon="scan">
          {t("nav.scan")}
        </NavLink>
      )}
      {can("crowd.read") && (
        <NavLink href={`${base}/crowd`} icon="crowd">
          {t("nav.crowd")}
        </NavLink>
      )}
    </>
  );
  // Gate staff work from the scanner; the booking and schedule lists are for the office.
  const office = !!current && current.role !== "gate_staff";
  const manageLinks = current &&
    ((office && (can("bookings.read") || can("schedule.read"))) ||
      can("content.edit") ||
      can("members.read")) && (
      <>
        {office && can("bookings.read") && (
          <NavLink href={`${base}/bookings`} icon="bookings">
            {t("nav.bookings")}
          </NavLink>
        )}
        {office && can("schedule.read") && (
          <NavLink href={`${base}/schedule`} icon="schedule">
            {t("nav.schedule")}
          </NavLink>
        )}
        {can("announcements.manage") && (
          <NavLink href={`${base}/announcements`} icon="announcements">
            {t("nav.announcements")}
          </NavLink>
        )}
        {can("content.edit") && (
          <NavLink href={`${base}/content`} icon="content">
            {t("nav.content")}
          </NavLink>
        )}
        {can("members.read") && (
          <NavLink href={`${base}/members`} icon="members">
            {t("nav.members")}
          </NavLink>
        )}
      </>
    );
  const recordLinks = current && (can("reports.read") || can("audit.read")) && (
    <>
      {can("reports.read") && (
        <NavLink href={`${base}/reports`} icon="reports">
          {t("reports.nav")}
        </NavLink>
      )}
      {can("audit.read") && (
        <NavLink href={`${base}/audit`} icon="audit">
          {t("nav.audit")}
        </NavLink>
      )}
    </>
  );
  const platformLinks = isPlatform && (
    <>
      <NavLink href="/admin/temples" icon="temples">
        {t("nav.temples")}
      </NavLink>
      {platformRolesAllow(me.platformRoles, "platform.content.review") && (
        <NavLink href="/admin/reviews" icon="reviews">
          {t("nav.reviews")}
        </NavLink>
      )}
      {platformRolesAllow(me.platformRoles, "platform.requests.manage") && (
        <NavLink href="/admin/temple-requests" icon="requests">
          {t("partners.nav")}
        </NavLink>
      )}
      <NavLink href="/admin/audit" icon="shield">
        {t("audit.platformTitle")}
      </NavLink>
      {platformRolesAllow(me.platformRoles, "platform.system.read") && (
        <NavLink href="/admin/system" icon="system">
          {t("system.nav")}
        </NavLink>
      )}
    </>
  );

  // Typing an address is not a way around the menu: another temple, or a page outside the person's role,
  // shows a clear message instead of the page. The API refuses these requests as well.
  const segment = templeId ? pathname.split("/")[3] : undefined;
  const denied: "temple" | "role" | null = !templeId
    ? null
    : !current
      ? "temple"
      : segment && !pageAllowed(current.role, segment)
        ? "role"
        : null;

  const doSignOut = async () => {
    await signOut();
    try {
      discardGateLists();
    } catch {
      /* Local storage may be blocked. Still leave the staff workspace. */
    }
    await refresh();
    router.replace("/sign-in");
  };
  const initial = (me.name || me.email).charAt(0).toUpperCase();

  const brand = (
    <Link href="/" className="flex min-w-0 items-center gap-2.5">
      <Mark />
      <span className="flex min-w-0 flex-col leading-tight lg:collapsed:sr-only">
        <span className="font-serif text-base font-semibold whitespace-nowrap">
          {t("common.productName")}
        </span>
        <span className="text-[0.66rem] font-semibold tracking-[0.14em] text-text-muted uppercase">
          {t("common.console")}
        </span>
      </span>
    </Link>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[var(--sidebar-w,272px)_minmax(0,1fr)] lg:collapsed:grid-cols-[4.25rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 font-semibold text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("nav.skip")}
      </a>
      {/* Phones and tablets: a bar with the name, the theme switch and a menu button. */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-sidebar/95 px-4 py-2.5 backdrop-blur lg:hidden">
        {brand}
        <div className="flex items-center gap-1.5">
          <ThemeToggle compact />
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="console-nav"
            onClick={() => {
              setOpenedAt(pathname);
              setMenuOpen((o) => !o);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold hover:bg-surface"
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            {t("nav.menu")}
          </button>
        </div>
      </header>

      {/* Small screens: the menu slides over the page, with a backdrop that closes it. */}
      {menuOpen && (
        <div
          aria-hidden="true"
          className="animate-fade fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="relative lg:border-r lg:border-border lg:bg-sidebar">
        <ResizeHandle width={width} />
        <aside
          id="console-nav"
          aria-label={t("nav.menuLabel")}
          onKeyDown={(e) => {
            if (e.key === "Escape" && menuOpen) setMenuOpen(false);
          }}
          className={cx(
            "flex-col gap-5 bg-sidebar px-3 py-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto lg:collapsed:px-2",
            menuOpen
              ? "animate-drawer fixed inset-y-0 left-0 z-50 flex w-[min(20rem,86vw)] overflow-y-auto border-r border-border shadow-2xl lg:static lg:w-auto lg:animate-none lg:shadow-none"
              : "hidden",
          )}
        >
          <div className="flex items-center justify-between gap-2 px-1 lg:collapsed:flex-col lg:collapsed:px-0">
            {brand}
            <CollapseButton />
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label={t("nav.close")}
              className="inline-flex size-10 items-center justify-center rounded-md text-text-muted hover:bg-surface hover:text-text lg:hidden"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          {me.memberships.length > 1 && (
            <label className="flex flex-col gap-1.5 px-1 text-sm lg:collapsed:hidden">
              <span className="text-[0.66rem] font-semibold tracking-[0.14em] text-text-muted uppercase">
                {t("nav.switchTemple")}
              </span>
              <select
                className="min-h-10 w-full rounded-md border border-border bg-surface px-2 text-sm font-medium"
                value={current?.templeId ?? ""}
                onChange={(e) => {
                  const m = me.memberships.find((x) => x.templeId === e.target.value);
                  if (m) router.push(roleHome(m.role, m.templeId));
                }}
              >
                <option value="">{t("nav.chooseTemple")}</option>
                {me.memberships.map((m) => (
                  <option key={m.templeId} value={m.templeId}>
                    {m.templeName}
                  </option>
                ))}
              </select>
            </label>
          )}

          <nav aria-label="Sections" className="flex flex-col gap-5">
            <div className="flex flex-col gap-0.5">
              <NavLink href="/" icon="home">
                {t("nav.home")}
              </NavLink>
            </div>
            {current && (
              <div className="flex flex-col gap-4">
                <div className="mx-1 flex flex-col gap-1.5 rounded-lg border border-border bg-surface px-3 py-2.5 lg:collapsed:hidden">
                  <p className="leading-snug font-semibold">{current.templeName}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-primary/12 px-2 py-0.5 text-xs font-semibold text-primary">
                      {t("nav.yourRole", { role: t(`role.${current.role}`) })}
                    </span>
                    {current.bookingMode === "DEMO" && (
                      <span className="rounded-full border border-warning/50 px-2 py-0.5 text-xs font-semibold text-warning">
                        {t("home.demoShort")}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  title={current.templeName}
                  className="mx-auto hidden size-9 items-center justify-center rounded-md border border-border bg-surface font-serif font-semibold text-primary lg:collapsed:flex"
                >
                  {current.templeName.charAt(0)}
                </span>
                {todayLinks && <NavGroup title={t("nav.groupToday")}>{todayLinks}</NavGroup>}
                {manageLinks && <NavGroup title={t("nav.groupManage")}>{manageLinks}</NavGroup>}
                {recordLinks && <NavGroup title={t("nav.groupInsights")}>{recordLinks}</NavGroup>}
              </div>
            )}
            {platformLinks && <NavGroup title={t("nav.platform")}>{platformLinks}</NavGroup>}
          </nav>

          <div className="mt-auto flex flex-col gap-3 border-t border-border px-1 pt-4 text-sm">
            <div className="lg:collapsed:hidden">
              <InstallApp />
            </div>
            <div className="hidden lg:block">
              <ThemeToggle />
            </div>
            <div className="flex min-w-0 items-center gap-2.5 lg:collapsed:flex-col">
              <span
                aria-hidden="true"
                title={me.name || maskAccountEmail(me.email)}
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary"
              >
                {initial}
              </span>
              <span className="flex min-w-0 flex-1 flex-col lg:collapsed:hidden">
                {me.name && <span className="truncate font-semibold">{me.name}</span>}
                <span className="truncate text-xs text-text-muted" title={maskAccountEmail(me.email)}>
                  {maskAccountEmail(me.email)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void doSignOut()}
                aria-label={t("common.signOut")}
                title={t("common.signOut")}
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface hover:text-danger"
              >
                <svg
                  aria-hidden="true"
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />
                </svg>
              </button>
            </div>
          </div>
        </aside>
      </div>

      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-[100rem] min-w-0 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 2xl:px-10"
      >
        {denied ? <AccessDenied kind={denied} role={current?.role} templeId={templeId} /> : children}
      </main>
    </div>
  );
}

type Width = { value: number; set: (w: number) => void; reset: () => void };

/** Sidebar width chosen by dragging, kept in this browser (the server reads it for the first paint). */
function useSidebarWidth(): Width {
  const [value, setValue] = useState<number>(SIDEBAR.initial);
  useEffect(() => {
    const v = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--sidebar-w"), 10);
    if (v >= SIDEBAR.min && v <= SIDEBAR.max) setValue(v);
  }, []);
  const set = (w: number) => {
    const v = Math.round(Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, w)));
    setValue(v);
    applySidebarWidth(v);
  };
  return { value, set, reset: () => set(SIDEBAR.initial) };
}

/** Folds the desktop menu down to icons, or opens it again. */
function CollapseButton() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(document.documentElement.dataset.sidebar === "collapsed");
  }, []);
  const toggle = () => {
    applyCollapsed(!collapsed);
    setCollapsed(!collapsed);
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
      title={collapsed ? t("nav.expand") : t("nav.collapse")}
      aria-pressed={collapsed}
      className="hidden size-9 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface hover:text-text lg:inline-flex"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 5h16v14H4zM9 5v14" />
        <path d={collapsed ? "M13 10l2 2-2 2" : "M16 10l-2 2 2 2"} />
      </svg>
    </button>
  );
}

/** Dark (the default) or warm ivory light theme, remembered in this browser. */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<ConsoleTheme>("dark");
  useEffect(() => setTheme(currentTheme()), []);
  const next: ConsoleTheme = theme === "dark" ? "light" : "dark";
  const label = next === "light" ? t("ctheme.toLight") : t("ctheme.toDark");
  const icon =
    next === "light"
      ? "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"
      : "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z";
  return (
    <button
      type="button"
      onClick={() => {
        applyTheme(next);
        setTheme(next);
      }}
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex min-h-9 items-center gap-2 rounded-md text-sm font-medium text-text-muted hover:bg-surface hover:text-text",
        compact
          ? "size-11 justify-center border border-border"
          : "w-full px-2 lg:collapsed:justify-center lg:collapsed:px-0",
      )}
    >
      <svg
        aria-hidden="true"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={icon} />
      </svg>
      {!compact && <span className="lg:collapsed:sr-only">{label}</span>}
    </button>
  );
}

/** The sidebar's right edge: drag it (or focus it and use the arrow keys) to make the menu wider or narrower. */
function ResizeHandle({ width }: { width: Width }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    start.current = { x: e.clientX, w: width.value };
    e.currentTarget.setPointerCapture(e.pointerId);
    document.body.style.userSelect = "none";
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current) width.set(start.current.w + e.clientX - start.current.x);
  };
  const onUp = () => {
    start.current = null;
    document.body.style.userSelect = "";
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 48 : 16;
    if (e.key === "ArrowRight") width.set(width.value + step);
    else if (e.key === "ArrowLeft") width.set(width.value - step);
    else if (e.key === "Home") width.set(SIDEBAR.min);
    else if (e.key === "End") width.set(SIDEBAR.max);
    else return;
    e.preventDefault();
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t("nav.resize")}
      aria-valuemin={SIDEBAR.min}
      aria-valuemax={SIDEBAR.max}
      aria-valuenow={width.value}
      tabIndex={0}
      title={t("nav.resizeHint")}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onDoubleClick={width.reset}
      onKeyDown={onKey}
      className="group absolute inset-y-0 -right-1.5 z-40 hidden w-3 cursor-col-resize touch-none focus-visible:outline-none lg:block lg:collapsed:hidden"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-transparent transition-colors group-hover:bg-primary/50 group-focus-visible:bg-primary group-active:bg-primary"
      />
    </div>
  );
}
