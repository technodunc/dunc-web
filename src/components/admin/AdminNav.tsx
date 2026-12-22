"use client";

import {
  ArrowLeftRight,
  Bell,
  Boxes,
  Building2,
  ChevronDown,
  CircleUser,
  ClipboardList,
  Contact,
  CupSoda,
  Download,
  FileText,
  FlaskConical,
  FolderOpen,
  Handshake,
  KanbanSquare,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  PackageOpen,
  ReceiptText,
  Settings,
  ShoppingCart,
  Store,
  Tags,
  TicketPercent,
  Truck,
  Undo2,
  Users,
  Wallet,
  Warehouse,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { DuncLogo } from "@/components/DuncLogo";
import { ThemeToggle } from "./ThemeToggle";
import { TourButton, TourHost } from "./Tour";
import type { ModuleKey } from "@/lib/admin/access";

// `module` decides who sees a link: only admins with view access to it.
// No module = every admin (their own profile).
type Leaf = {
  path: string;
  label: string;
  icon: LucideIcon;
  module?: ModuleKey;
  badge?: "reviews";
  superadminOnly?: boolean;
};
type Section = Leaf & { children?: Leaf[] };

// The module order the owner asked for. A section with children opens to show them.
const SECTIONS: Section[] = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard, module: "dashboard" },
  { path: "/items", label: "Items", icon: Package, module: "items" },
  {
    path: "/purchases",
    label: "Purchases",
    icon: ClipboardList,
    children: [
      {
        path: "/purchases/vendors",
        label: "Vendors",
        icon: Handshake,
        module: "purchases",
      },
      {
        path: "/purchases",
        label: "Purchase orders",
        icon: PackageOpen,
        module: "purchases",
      },
      {
        path: "/purchases/sleeves",
        label: "Sleeves",
        icon: Layers,
        module: "purchases",
      },
      {
        path: "/purchases/orders",
        label: "Cans",
        icon: CupSoda,
        module: "purchases",
      },
    ],
  },
  { path: "/batches", label: "Batches", icon: FlaskConical, module: "batches" },
  {
    path: "/inventory",
    label: "Inventory",
    icon: Boxes,
    children: [
      { path: "/inventory", label: "Stock", icon: Boxes, module: "inventory" },
      {
        path: "/inventory/pipeline",
        label: "Pipeline",
        icon: KanbanSquare,
        module: "inventory",
      },
      {
        path: "/inventory/returns",
        label: "Returns",
        icon: Undo2,
        module: "inventory",
      },
    ],
  },
  {
    path: "/sales",
    label: "Sales",
    icon: ReceiptText,
    children: [
      { path: "/sales", label: "Orders", icon: ShoppingCart, module: "sales" },
      {
        path: "/sales/invoices",
        label: "Invoices",
        icon: FileText,
        module: "sales",
      },
      {
        path: "/sales/customers",
        label: "Customers",
        icon: Contact,
        module: "sales",
      },
      {
        path: "/sales/exports",
        label: "Exports",
        icon: Download,
        module: "sales",
      },
    ],
  },
  {
    path: "/distribution",
    label: "Distribution",
    icon: Truck,
    children: [
      {
        path: "/distribution",
        label: "Warehouses",
        icon: Warehouse,
        module: "distribution",
      },
      {
        path: "/distribution/dispatches",
        label: "Dispatches",
        icon: Truck,
        module: "distribution",
      },
    ],
  },
  {
    path: "/store",
    label: "Online Store",
    icon: Store,
    children: [
      {
        path: "/store",
        label: "Listings",
        icon: LayoutTemplate,
        module: "store",
      },
      {
        path: "/store/reviews",
        label: "Reviews",
        icon: MessageSquareText,
        module: "store",
        badge: "reviews",
      },
      {
        path: "/store/coupons",
        label: "Coupons",
        icon: TicketPercent,
        module: "store",
      },
    ],
  },
  {
    path: "/expenses",
    label: "Expenses",
    icon: Wallet,
    children: [
      {
        path: "/expenses",
        label: "Transactions",
        icon: ArrowLeftRight,
        module: "expenses",
      },
      {
        path: "/expenses/categories",
        label: "Categories",
        icon: Tags,
        module: "expenses",
      },
    ],
  },
  { path: "/docs", label: "Docs", icon: FolderOpen, module: "docs" },
  {
    path: "/settings",
    label: "Settings",
    icon: Settings,
    children: [
      {
        path: "/settings",
        label: "Company",
        icon: Building2,
        module: "settings",
      },
      {
        path: "/settings/users",
        label: "Users and access",
        icon: Users,
        superadminOnly: true,
      },
      { path: "/settings/profile", label: "My profile", icon: CircleUser },
    ],
  },
];

type Props = {
  /** "/admin", or "" when the portal runs on its own subdomain. */
  base: string;
  superadmin: boolean;
  /** The modules this admin may view. */
  canView: ModuleKey[];
  pendingReviews: number;
  unread: number;
  user: { name: string; email: string; avatarUrl: string | null };
  shopUrl: string;
};

/**
 * Portal navigation: a fixed sidebar from the md breakpoint up; on phones a
 * top bar, a bottom bar with the main sections, and a full menu behind "More".
 */
export function AdminNav({
  base,
  superadmin,
  canView,
  pendingReviews,
  unread,
  user,
  shopUrl,
}: Props) {
  const pathname = usePathname();
  const here =
    (base && pathname.startsWith(base)
      ? pathname.slice(base.length)
      : pathname) || "/";
  const href = (path: string) => `${base}${path === "/" ? "" : path}` || "/";
  const under = (path: string) =>
    path === "/" ? here === "/" : here === path || here.startsWith(`${path}/`);

  const allowed = (l: Leaf) =>
    (!l.superadminOnly || superadmin) &&
    (!l.module || canView.includes(l.module));
  // A section stays only while the admin may open at least one page in it.
  const sections = SECTIONS.flatMap((s): Section[] => {
    if (!s.children) return allowed(s) ? [s] : [];
    const children = s.children.filter(allowed);
    return children.length ? [{ ...s, path: children[0].path, children }] : [];
  });
  // The current page is the deepest link whose path the address starts with.
  const leaves = sections.flatMap((s) => s.children ?? [s]);
  const current = leaves
    .filter((l) => under(l.path))
    .sort((a, b) => b.path.length - a.path.length)[0]?.path;
  const activeSection = sections.find((s) =>
    s.children
      ? s.children.some((c) => c.path === current)
      : s.path === current,
  );

  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState(false);
  const isOpen = (s: Section) => open[s.path] ?? s === activeSection;

  // Close the phone menu when Escape is pressed.
  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [menu]);

  const signOut = `${base}/auth/signout`;
  const initial = (user.name || user.email).charAt(0).toUpperCase();
  const row =
    "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors";
  const tone = (active: boolean) =>
    active
      ? "bg-raised font-medium text-fg"
      : "text-muted hover:bg-raised hover:text-fg";
  const count = (leaf: Leaf) =>
    leaf.badge === "reviews" && pendingReviews > 0 ? (
      <span
        className="badge badge-warn"
        aria-label={`${pendingReviews} waiting`}
      >
        {pendingReviews}
      </span>
    ) : null;

  const list = (onGo?: () => void) => (
    <ul className="space-y-0.5">
      {sections.map((s) => {
        const Icon = s.icon;
        if (!s.children) {
          const active = s.path === current;
          return (
            <li key={s.path}>
              <Link
                href={href(s.path)}
                onClick={onGo}
                aria-current={active ? "page" : undefined}
                className={`${row} ${tone(active)}`}
              >
                <Icon size={16} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                <span className="flex-1">{s.label}</span>
              </Link>
            </li>
          );
        }
        const expanded = isOpen(s);
        const inside = s === activeSection;
        const waiting =
          s.children.some((c) => c.badge === "reviews") && pendingReviews > 0;
        return (
          <li key={s.path}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen((o) => ({ ...o, [s.path]: !expanded }))}
              className={`${row} ${inside ? "font-medium text-fg" : "text-muted"} hover:bg-raised hover:text-fg`}
            >
              <Icon size={16} strokeWidth={inside ? 2.2 : 1.8} aria-hidden />
              <span className="flex-1 text-left">{s.label}</span>
              {!expanded && waiting && (
                <span className="h-2 w-2 rounded-full bg-warn" aria-hidden />
              )}
              <ChevronDown
                size={14}
                aria-hidden
                className={`transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
              />
            </button>
            {expanded && (
              <ul className="ml-[18px] mt-0.5 space-y-0.5 border-l border-line pl-2">
                {s.children.map((c) => {
                  const active = c.path === current;
                  const CIcon = c.icon;
                  return (
                    <li key={c.path}>
                      <Link
                        href={href(c.path)}
                        onClick={onGo}
                        aria-current={active ? "page" : undefined}
                        className={`${row} h-8! text-[13px] ${tone(active)}`}
                      >
                        <CIcon
                          size={15}
                          strokeWidth={active ? 2.1 : 1.7}
                          aria-hidden
                        />
                        <span className="flex-1">{c.label}</span>
                        {count(c)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );

  const bell = (size: number) => (
    <Link
      href={href("/notifications")}
      className="btn btn-ghost btn-sm relative px-2!"
      aria-label={
        unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
      }
      title="Notifications"
    >
      <Bell size={size} aria-hidden />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );

  const footer = (onGo?: () => void) => (
    <>
      <a
        href={shopUrl}
        target="_blank"
        rel="noreferrer"
        className={`${row} ${tone(false)}`}
      >
        <Store size={16} strokeWidth={1.8} aria-hidden />
        View shop
      </a>
      <div className="mt-2 flex items-center gap-2.5 px-2.5 py-2">
        <Link
          href={href("/settings/profile")}
          onClick={onGo}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md"
          title="My profile"
        >
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatarUrl}
              alt=""
              width={28}
              height={28}
              referrerPolicy="no-referrer"
              className="h-7 w-7 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fg text-xs font-semibold text-bg"
            >
              {initial}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium leading-tight">
              {user.name || "Admin"}
            </span>
            <span className="block truncate text-xs text-muted">
              {user.email}
            </span>
          </span>
        </Link>
        <form action={signOut} method="post">
          <button
            type="submit"
            className="btn btn-ghost btn-sm px-2!"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={15} aria-hidden />
          </button>
        </form>
      </div>
    </>
  );

  // Phone bottom bar: four sections and the full menu.
  const quick = ["/", "/inventory", "/sales", "/purchases"]
    .map((p) =>
      sections.find((s) => s.path === p || s.path.startsWith(`${p}/`)),
    )
    .filter((s): s is Section => !!s);

  return (
    <>
      <TourHost base={base} />
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface md:flex">
        <div className="flex h-14 items-center gap-2 border-b border-line pl-5 pr-3">
          <DuncLogo className="h-[18px] w-auto" />
          <span className="badge">Admin</span>
          <span className="flex-1" />
          <ThemeToggle className="mr-1" />
          <TourButton base={base} />
          {bell(16)}
        </div>
        <nav aria-label="Admin" className="flex-1 overflow-y-auto p-3">
          {list()}
        </nav>
        <div className="border-t border-line p-3">{footer()}</div>
      </aside>

      {/* Phone top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/90 px-4 backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          <DuncLogo className="h-[18px] w-auto" />
          <span className="badge">Admin</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <TourButton base={base} />
          {bell(18)}
        </div>
      </header>

      {/* Phone bottom bar */}
      <nav
        aria-label="Main sections"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {quick.map((s) => {
          const Icon = s.icon;
          const active = s === activeSection;
          return (
            <Link
              key={s.path}
              href={href(s.path)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] ${active ? "font-medium text-fg" : "text-muted"}`}
            >
              <Icon size={19} strokeWidth={active ? 2.2 : 1.7} aria-hidden />
              {s.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMenu(true)}
          aria-haspopup="dialog"
          aria-expanded={menu}
          className="relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] text-muted"
        >
          <Menu size={19} strokeWidth={1.7} aria-hidden />
          More
          {pendingReviews > 0 && (
            <span
              className="absolute right-[calc(50%-18px)] top-2 h-2 w-2 rounded-full bg-warn"
              aria-hidden
            />
          )}
        </button>
      </nav>

      {/* Phone full menu */}
      {menu && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-40 flex flex-col bg-surface md:hidden"
        >
          <div className="flex h-14 items-center justify-between border-b border-line px-4">
            <span className="text-sm font-medium">Menu</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm px-2!"
              onClick={() => setMenu(false)}
              aria-label="Close menu"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
          <nav aria-label="Admin" className="flex-1 overflow-y-auto p-3">
            {list(() => setMenu(false))}
          </nav>
          <div className="border-t border-line p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
            {footer(() => setMenu(false))}
          </div>
        </div>
      )}
    </>
  );
}
