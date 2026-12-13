import { ChevronDown, Pencil, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { AccessMatrix } from "@/components/admin/AccessMatrix";
import { Avatar, photoUrl } from "@/components/admin/Avatar";
import { RoleForm } from "@/components/admin/RoleForm";
import { PageHeader, fmtDate, fmtDateTime, inr } from "@/components/admin/ui";
import { type Access, type ModuleKey, noAccess } from "@/lib/admin/access";
import { requireSuperadmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Users and access" };

type Order = {
  id: string;
  number: string;
  bill_to: { email?: string; city?: string } | null;
  total: number;
  created_at: string;
  order_items: { description: string; cans: number }[];
};

const ROLE_LABEL = { customer: "Customer", admin: "Admin", superadmin: "Superadmin" } as const;

function RoleBadge({ role, invited }: { role: keyof typeof ROLE_LABEL; invited?: boolean }) {
  if (invited) return <span className="badge badge-warn">{ROLE_LABEL[role]} · not signed in yet</span>;
  if (role === "superadmin") {
    return (
      <span className="badge badge-success">
        <ShieldCheck size={12} aria-hidden />
        Superadmin
      </span>
    );
  }
  return <span className={role === "admin" ? "badge badge-success" : "badge"}>{ROLE_LABEL[role]}</span>;
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm">{children}</dd>
    </div>
  );
}

// Superadmin only. The role and the module switches are read on every
// request, so a change takes effect on the person's next click.
export default async function UsersPage() {
  const me = await requireSuperadmin();
  const supabase = await createClient();
  const [{ data: users }, { data: grants }, orderResult, photoResult] = await Promise.all([
    supabase
      .from("users")
      .select("id, email, first_name, last_name, phone, role, created_at, last_login_at, user_access!user_access_user_id_fkey(module, can_view, can_edit)")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("role_grants").select("email, role, created_at"),
    supabase
      .from("orders")
      .select("id, number, bill_to, total, created_at, order_items(description, cans)")
      .in("status", ["confirmed", "dispatched", "delivered"])
      .order("created_at", { ascending: false })
      .limit(1000),
    // Asked for apart from the rest: until migration 0008 is run this query
    // fails, and the screen must still open (rows then show the first letter).
    supabase.from("users").select("id, avatar_path, google_photo_url").limit(200),
  ]);
  const photos = new Map(
    ((photoResult.data ?? []) as { id: string; avatar_path: string | null; google_photo_url: string | null }[]).map((p) => [
      p.id,
      photoUrl(p.avatar_path, p.google_photo_url),
    ]),
  );
  const ordersReady = !orderResult.error;
  const orders = (orderResult.data ?? []) as unknown as Order[];
  const all = (users ?? []) as {
    id: string;
    email: string;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    role: keyof typeof ROLE_LABEL;
    created_at: string;
    last_login_at: string | null;
    user_access: { module: string; can_view: boolean; can_edit: boolean }[];
  }[];
  const accessOf = (rows: (typeof all)[number]["user_access"]): Access => {
    const access = noAccess();
    for (const r of rows ?? []) {
      if (r.module in access) access[r.module as ModuleKey] = { view: r.can_view, edit: r.can_view && r.can_edit };
    }
    return access;
  };
  // A role given by email to someone who has never signed in.
  const invited = (grants ?? []).filter((g) => !all.some((u) => u.email === g.email));

  return (
    <>
      <PageHeader title="Users and access" description="Everyone who has signed in. A new person signs in once with Google and appears here as a customer. Open their row, then use Edit to make them an admin and set what they may view and edit." />

      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
          All users <span className="font-normal text-muted">· {all.length + invited.length}</span>
        </h2>
        <ul>
          {all.map((u) => {
            const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || "No name yet";
            const mine = orders.filter((o) => o.bill_to?.email?.toLowerCase() === u.email.toLowerCase());
            const spent = mine.reduce((n, o) => n + Number(o.total), 0);
            return (
              <li key={u.id} className="border-b border-line last:border-0">
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                    <Avatar src={photos.get(u.id) ?? null} name={u.first_name || u.email} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {name}
                        {u.id === me.id && <span className="font-normal text-muted"> (you)</span>}
                      </p>
                      <p className="truncate text-[13px] text-muted">{u.email}</p>
                    </div>
                    {ordersReady && mine.length > 0 && (
                      <span className="hidden text-xs text-muted sm:block">
                        {mine.length} {mine.length === 1 ? "order" : "orders"}
                      </span>
                    )}
                    <RoleBadge role={u.role} />
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    />
                  </summary>

                  <div className="space-y-6 border-t border-line bg-bg px-4 py-5 sm:px-5">
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                      <Detail label="Name">{name}</Detail>
                      <Detail label="Email">{u.email}</Detail>
                      <Detail label="Phone">{u.phone || "Not given"}</Detail>
                      <Detail label="Date added">{fmtDate(u.created_at)}</Detail>
                      <Detail label="Last login">{u.last_login_at ? fmtDateTime(u.last_login_at) : "Not recorded yet"}</Detail>
                      <Detail label="Orders">{ordersReady ? mine.length : "–"}</Detail>
                      <Detail label="Total spent">{ordersReady ? inr(spent) : "–"}</Detail>
                    </dl>

                    <div>
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Role</h3>
                      {u.role === "superadmin" ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <RoleBadge role={u.role} />
                          <p className="text-[13px] text-muted">Permanent. The superadmin role cannot be changed or given to another person.</p>
                        </div>
                      ) : (
                        <details className="group/role">
                          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 [&::-webkit-details-marker]:hidden">
                            <RoleBadge role={u.role} />
                            <span className="btn btn-sm">
                              <Pencil size={14} aria-hidden />
                              <span className="group-open/role:hidden">Edit</span>
                              <span className="hidden group-open/role:inline">Close</span>
                            </span>
                          </summary>
                          <div className="mt-3">
                            <RoleForm email={u.email} role={u.role} />
                          </div>
                        </details>
                      )}
                    </div>

                    {u.role !== "customer" && (
                      <div>
                        <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Access</h3>
                        {u.role === "superadmin" ? (
                          <p className="text-[13px] text-muted">The superadmin can view and edit every module.</p>
                        ) : (
                          <AccessMatrix userId={u.id} name={u.first_name || u.email} initial={accessOf(u.user_access)} />
                        )}
                      </div>
                    )}

                    <div>
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Order history</h3>
                      {!ordersReady ? (
                        <p className="text-[13px] text-muted">Orders could not be loaded.</p>
                      ) : mine.length === 0 ? (
                        <p className="text-[13px] text-muted">No orders placed with this email.</p>
                      ) : (
                        <ul className="card divide-y divide-line">
                          {mine.map((o) => (
                            <li key={o.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-3 py-2.5">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm">
                                  {o.order_items.map((i) => `${i.description} (${i.cans} cans)`).join(", ")}
                                </p>
                                <p className="text-xs text-muted">
                                  {fmtDate(o.created_at)} · {o.bill_to?.city} · <span className="font-mono">{o.number}</span>
                                </p>
                              </div>
                              <span className="font-mono text-sm">{inr(Number(o.total))}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
          {invited.map((g) => (
            <li key={g.email} className="border-b border-line last:border-0">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium">{g.email}</p>
                  <RoleBadge role={g.role as keyof typeof ROLE_LABEL} invited />
                  <ChevronDown
                    size={16}
                    aria-hidden
                    className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                <div className="border-t border-line bg-bg px-4 py-5 sm:px-5">
                  {g.role === "superadmin" ? (
                    <p className="text-[13px] text-muted">The superadmin role cannot be changed.</p>
                  ) : (
                    <>
                      <RoleForm email={g.email} role="admin" />
                      <p className="mt-3 text-[13px] text-muted">Access per module can be set after this person signs in once.</p>
                    </>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
