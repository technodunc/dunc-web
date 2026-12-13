import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ReorderAlerts } from "@/components/admin/ReorderAlerts";
import { Empty, PageHeader, inrExact } from "@/components/admin/ui";
import { adminBase, adminHref, requireAccess } from "@/lib/admin/auth";
import { reorderSuggestions } from "@/lib/admin/reorder";
import { PO_STATUS, cans, fmtDay, lotToPo } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Purchase orders" };

type Row = {
  key: string;
  href: string;
  code: string;
  type: "Cans" | "Sleeves";
  what: string;
  vendor: string;
  qty: number;
  value: number;
  ordered_at: string;
  status: string;
};

const STATUSES = ["open", "in_progress", "completed", "cancelled"] as const;

// Everything DUNC orders: cans from the manufacturer and sleeves from the
// printer. An order is Open, then In progress, then Completed. Only a
// completed order adds to stock.
export default async function PurchaseOrders({ searchParams }: { searchParams: Promise<{ status?: string; type?: string }> }) {
  const admin = await requireAccess("purchases");
  const base = await adminBase();
  const { status, type } = await searchParams;
  const supabase = await createClient();
  const [lots, sleeveOrders, suggestions] = await Promise.all([
    supabase
      .from("lots")
      .select("id, code, status, ordered_at, vendor:vendors(name), lot_items(cans_ordered, cans_received, unit_cost, product:items(name))")
      .eq("kind", "purchase")
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("sleeve_orders")
      .select("id, code, status, ordered_at, qty, qty_received, unit_cost, vendor:vendors(name), sleeve:sleeves(code)")
      .order("created_at", { ascending: false })
      .limit(300),
    reorderSuggestions(supabase),
  ]);
  const error = lots.error ?? sleeveOrders.error;
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);

  const rows: Row[] = [
    ...(lots.data ?? []).map((l): Row => {
      const lines = l.lot_items as unknown as { cans_ordered: number; cans_received: number; unit_cost: number; product: { name: string } | null }[];
      const done = l.status === "received";
      return {
        key: l.id,
        href: adminHref(base, `/purchases/orders/${l.id}`),
        code: l.code,
        type: "Cans",
        what: lines.map((i) => i.product?.name).filter(Boolean).join(", "),
        vendor: one(l.vendor as unknown as { name: string } | null)?.name ?? "–",
        qty: lines.reduce((n, i) => n + (done ? i.cans_received : i.cans_ordered), 0),
        value: lines.reduce((n, i) => n + (done ? i.cans_received : i.cans_ordered) * Number(i.unit_cost), 0),
        ordered_at: l.ordered_at,
        status: lotToPo(l.status),
      };
    }),
    ...(sleeveOrders.data ?? []).map((o): Row => {
      const qty = o.status === "completed" ? (o.qty_received ?? o.qty) : o.qty;
      return {
        key: o.id,
        href: adminHref(base, `/purchases/sleeves#order-${o.id}`),
        code: o.code,
        type: "Sleeves",
        what: one(o.sleeve as unknown as { code: string } | null)?.code ?? "",
        vendor: one(o.vendor as unknown as { name: string } | null)?.name ?? "–",
        qty,
        value: qty * Number(o.unit_cost),
        ordered_at: o.ordered_at,
        status: o.status,
      };
    }),
  ].sort((a, b) => b.ordered_at.localeCompare(a.ordered_at));

  const ofType = rows.filter((r) => !type || r.type.toLowerCase() === type);
  const shown = ofType.filter((r) => !status || r.status === status);
  const link = (next: { status?: string; type?: string }) => {
    const q = new URLSearchParams();
    const s = "status" in next ? next.status : status;
    const ty = "type" in next ? next.type : type;
    if (s) q.set("status", s);
    if (ty) q.set("type", ty);
    return adminHref(base, `/purchases${q.size ? `?${q}` : ""}`);
  };
  const chip = (active: boolean) => `btn btn-sm ${active ? "btn-primary" : ""}`;

  return (
    <>
      <PageHeader
        title="Purchase orders"
        description="Everything DUNC orders starts here: Open, then In progress, then Completed. Only a completed order adds to stock."
      >
        {admin.access.purchases.edit && (
          <>
            <Link href={adminHref(base, "/purchases/sleeves#new-order")} className="btn">
              <Plus size={16} aria-hidden />
              Sleeves
            </Link>
            <Link href={adminHref(base, "/purchases/orders/new")} className="btn btn-primary">
              <Plus size={16} aria-hidden />
              Cans
            </Link>
          </>
        )}
      </PageHeader>

      <ReorderAlerts suggestions={suggestions} base={base} canEdit={admin.access.purchases.edit} />

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Purchase orders could not be loaded: {error.message}
        </p>
      ) : rows.length === 0 ? (
        <Empty
          title="No purchase orders yet"
          body="Raise the first one for the cans you are ordering from the manufacturer. Mark it done when the cans arrive, and they enter stock."
          action={admin.access.purchases.edit ? { href: adminHref(base, "/purchases/orders/new"), label: "New purchase order" } : undefined}
        />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Link href={link({ status: undefined })} className={chip(!status)} aria-current={!status ? "true" : undefined}>
              All · {ofType.length}
            </Link>
            {STATUSES.map((s) => (
              <Link key={s} href={link({ status: s })} className={chip(status === s)} aria-current={status === s ? "true" : undefined}>
                {PO_STATUS[s].label} · {ofType.filter((r) => r.status === s).length}
              </Link>
            ))}
            <span className="flex-1" />
            {(["", "cans", "sleeves"] as const).map((ty) => (
              <Link key={ty} href={link({ type: ty || undefined })} className={chip((type ?? "") === ty)} aria-current={(type ?? "") === ty ? "true" : undefined}>
                {ty === "" ? "Cans and sleeves" : ty === "cans" ? "Cans" : "Sleeves"}
              </Link>
            ))}
          </div>
          <section className="card overflow-hidden">
            {shown.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">No purchase orders match this filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-line bg-raised text-xs text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-medium">Order</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">For</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Vendor</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Ordered</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Quantity</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Value</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.key} className="relative border-b border-line last:border-0 hover:bg-raised">
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <Link href={r.href} className="font-mono text-[13px] font-medium after:absolute after:inset-0 after:content-['']">
                            {r.code}
                          </Link>
                        </td>
                        <td className="max-w-[260px] px-4 py-2.5">
                          <span className="badge mr-2">{r.type}</span>
                          <span className="text-[13px]">{r.what}</span>
                        </td>
                        <td className="px-4 py-2.5 text-[13px] text-muted">{r.vendor}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-[13px] text-muted">{fmtDay(r.ordered_at)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{cans(r.qty)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{r.value > 0 ? inrExact(Math.round(r.value * 100) / 100) : "–"}</td>
                        <td className="px-4 py-2.5">
                          <span className={PO_STATUS[r.status]?.badge}>{PO_STATUS[r.status]?.label ?? r.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
