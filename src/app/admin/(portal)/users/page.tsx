import { ChevronDown, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { RoleForm } from "@/components/admin/RoleForm";
import { PageHeader, fmtDate, inr } from "@/components/admin/ui";
import { requireSuperadmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Users" };

type OrderItem = { name: string; pack: number; qty: number; subscribe?: boolean };
type Order = {
  id: string;
  razorpay_order_id: string;
  email: string;
  items: OrderItem[];
  total: number;
  city: string;
  created_at: string;
  paid_at: string | null;
};
type Address = {
  id: string;
  user_id: string;
  label: string | null;
  name: string | null;
  phone: string | null;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  pincode: string;
  is_default: boolean;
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

// Superadmin only. Roles are checked on every request, so a change takes
// effect on the person's next click.
export default async function UsersPage() {
  const me = await requireSuperadmin();
  const supabase = await createClient();
  const [{ data: users }, { data: grants }, { data: addresses }, orderResult] = await Promise.all([
    supabase
      .from("users")
      .select("id, email, first_name, last_name, phone, role, created_at")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("role_grants").select("email, role, created_at"),
    supabase
      .from("user_addresses")
      .select("id, user_id, label, name, phone, line1, line2, city, state, pincode, is_default")
      .order("is_default", { ascending: false }),
    supabase
      .from("orders")
      .select("id, razorpay_order_id, email, items, total, city, created_at, paid_at")
      .eq("status", "paid")
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);
  // False until supabase/migrations/0002_orders.sql has been run.
  const ordersReady = !orderResult.error;
  const orders = (orderResult.data ?? []) as Order[];
  const all = (users ?? []) as {
    id: string;
    email: string;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    role: keyof typeof ROLE_LABEL;
    created_at: string;
  }[];
  // A role given by email to someone who has never signed in.
  const invited = (grants ?? []).filter((g) => !all.some((u) => u.email === g.email));

  return (
    <>
      <PageHeader title="Users" description="Everyone with an account. Open a row for details and orders." />

      <section className="card p-4 sm:p-5">
        <h2 className="text-sm font-medium">Change a role by email</h2>
        <p className="mb-4 mt-0.5 text-[13px] text-muted">
          Works before the person has signed in. Admins manage products, reviews and content, but not users.
        </p>
        <RoleForm />
      </section>

      <section className="card mt-6 overflow-hidden">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
          All users <span className="font-normal text-muted">· {all.length + invited.length}</span>
        </h2>
        <ul>
          {all.map((u) => {
            const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || "No name yet";
            const mine = orders.filter((o) => o.email === u.email.toLowerCase());
            const spent = mine.reduce((n, o) => n + o.total, 0);
            const book = ((addresses ?? []) as Address[]).filter((a) => a.user_id === u.id);
            return (
              <li key={u.id} className="border-b border-line last:border-0">
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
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
                      <Detail label="Phone">{u.phone || "Not given"}</Detail>
                      <Detail label="Joined">{fmtDate(u.created_at)}</Detail>
                      <Detail label="Orders">{ordersReady ? mine.length : "–"}</Detail>
                      <Detail label="Total spent">{ordersReady ? inr(spent) : "–"}</Detail>
                    </dl>

                    {u.role === "superadmin" ? (
                      <p className="text-[13px] text-muted">The superadmin role cannot be changed.</p>
                    ) : (
                      <RoleForm email={u.email} role={u.role} />
                    )}

                    <div>
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Addresses</h3>
                      {book.length === 0 ? (
                        <p className="text-[13px] text-muted">No saved addresses.</p>
                      ) : (
                        <ul className="grid gap-2 sm:grid-cols-2">
                          {book.map((a) => (
                            <li key={a.id} className="card p-3 text-[13px]">
                              <p className="font-medium">
                                {a.label || a.name || "Address"}
                                {a.is_default && <span className="badge ml-2">Default</span>}
                              </p>
                              <p className="mt-1 text-muted">
                                {[a.line1, a.line2, a.city, a.state].filter(Boolean).join(", ")} {a.pincode}
                              </p>
                              {a.phone && <p className="text-muted">{a.phone}</p>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Order history</h3>
                      {!ordersReady ? (
                        <p className="text-[13px] text-muted">
                          Orders are not being saved yet. Run <code className="font-mono">supabase/migrations/0002_orders.sql</code> in the
                          Supabase SQL editor.
                        </p>
                      ) : mine.length === 0 ? (
                        <p className="text-[13px] text-muted">No orders placed with this email.</p>
                      ) : (
                        <ul className="card divide-y divide-line">
                          {mine.map((o) => (
                            <li key={o.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-3 py-2.5">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm">
                                  {o.items
                                    .map((i) => `${i.qty} × ${i.name} (${i.pack} cans)`)
                                    .join(", ")}
                                </p>
                                <p className="text-xs text-muted">
                                  {fmtDate(o.paid_at ?? o.created_at)} · {o.city} ·{" "}
                                  <span className="font-mono">{o.razorpay_order_id}</span>
                                </p>
                              </div>
                              <span className="font-mono text-sm">{inr(o.total)}</span>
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
                    <RoleForm email={g.email} role="admin" />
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
