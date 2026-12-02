"use client";

import {
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Package,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DuncLogo } from "@/components/DuncLogo";

const ITEMS = [
  { path: "/", label: "Overview", icon: LayoutDashboard },
  { path: "/products", label: "Products", icon: Package },
  { path: "/reviews", label: "Reviews", icon: MessageSquareText },
  { path: "/expenses", label: "Expenses", icon: Wallet },
  { path: "/users", label: "Users", icon: Users, superadminOnly: true },
] as const;

type Props = {
  /** "/admin", or "" when the portal runs on its own subdomain. */
  base: string;
  superadmin: boolean;
  pendingReviews: number;
  user: { name: string; email: string };
  shopUrl: string;
};

/**
 * Portal navigation: a fixed sidebar from the md breakpoint up, a top bar
 * plus a bottom tab bar on phones.
 */
export function AdminNav({ base, superadmin, pendingReviews, user, shopUrl }: Props) {
  const pathname = usePathname();
  const items = ITEMS.filter((i) => !("superadminOnly" in i) || superadmin).map((i) => {
    const href = `${base}${i.path === "/" ? "" : i.path}` || "/";
    const active = i.path === "/" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
    return { ...i, href, active };
  });
  const signOut = `${base}/auth/signout`;
  const initial = (user.name || user.email).charAt(0).toUpperCase();

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface md:flex">
        <div className="flex h-14 items-center gap-2 border-b border-line px-5">
          <DuncLogo className="h-[18px] w-auto" />
          <span className="badge">Admin</span>
        </div>
        <nav aria-label="Admin" className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {items.map(({ href, label, icon: Icon, active, path }) => (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors ${
                active ? "bg-raised font-medium text-fg" : "text-muted hover:bg-raised hover:text-fg"
              }`}
            >
              <Icon size={16} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
              <span className="flex-1">{label}</span>
              {path === "/reviews" && pendingReviews > 0 && (
                <span className="badge badge-warn" aria-label={`${pendingReviews} waiting`}>
                  {pendingReviews}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <a
            href={shopUrl}
            target="_blank"
            rel="noreferrer"
            className="flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm text-muted transition-colors hover:bg-raised hover:text-fg"
          >
            <Store size={16} strokeWidth={1.8} aria-hidden />
            View shop
          </a>
          <div className="mt-2 flex items-center gap-2.5 px-2.5 py-2">
            <span
              aria-hidden
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fg text-xs font-semibold text-bg"
            >
              {initial}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium leading-tight">{user.name || "Admin"}</p>
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
            <form action={signOut} method="post">
              <button type="submit" className="btn btn-ghost btn-sm px-2!" aria-label="Sign out" title="Sign out">
                <LogOut size={15} aria-hidden />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Phone top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/90 px-4 backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          <DuncLogo className="h-[18px] w-auto" />
          <span className="badge">Admin</span>
        </div>
        <form action={signOut} method="post">
          <button type="submit" className="btn btn-ghost btn-sm" aria-label="Sign out">
            <LogOut size={16} aria-hidden />
          </button>
        </form>
      </header>

      {/* Phone tab bar */}
      <nav
        aria-label="Admin"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {items.map(({ href, label, icon: Icon, active, path }) => (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] ${
              active ? "font-medium text-fg" : "text-muted"
            }`}
          >
            <Icon size={19} strokeWidth={active ? 2.2 : 1.7} aria-hidden />
            {label}
            {path === "/reviews" && pendingReviews > 0 && (
              <span className="absolute right-[calc(50%-18px)] top-2 h-2 w-2 rounded-full bg-warn" aria-hidden />
            )}
          </Link>
        ))}
      </nav>
    </>
  );
}
