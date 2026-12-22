import type { Metadata } from "next";
import { AddMenu } from "@/components/admin/AddMenu";
import {
  PurchaseOrderList,
  type PoRow,
} from "@/components/admin/PurchaseOrderList";
import { ReorderAlerts } from "@/components/admin/ReorderAlerts";
import { Empty, PageHeader, inrExact } from "@/components/admin/ui";
import { adminBase, adminHref, requireAccess } from "@/lib/admin/auth";
import { reorderSuggestions } from "@/lib/admin/reorder";
import { PO_STATUS, cans, fmtDay, lotToPo } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Purchase orders" };

type Row = Omit<
  PoRow,
  "ordered" | "qty" | "value" | "statusLabel" | "statusBadge"
> & { qty: number; value: number; ordered_at: string };

// Everything DUNC orders: cans from the manufacturer and sleeves from the
// printer. An order is Open, then In progress, then Completed. Only a
// completed order adds to stock.
export default async function PurchaseOrders() {
  const admin = await requireAccess("purchases");
  const base = await adminBase();
  const supabase = await createClient();
  const [lots, sleeveOrders, suggestions] = await Promise.all([
    supabase
      .from("lots")
      .select(
        "id, code, status, ordered_at, vendor:vendors(name), lot_items(cans_ordered, cans_received, unit_cost, product:items(name))",
      )
      .eq("kind", "purchase")
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("sleeve_orders")
      .select(
        "id, code, status, ordered_at, qty, qty_received, unit_cost, vendor:vendors(name), sleeve:sleeves(code)",
      )
      .order("created_at", { ascending: false })
      .limit(300),
    reorderSuggestions(supabase),
  ]);
  const error = lots.error ?? sleeveOrders.error;
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);

  const rows: Row[] = [
    ...(lots.data ?? []).map((l): Row => {
      const lines = l.lot_items as unknown as {
        cans_ordered: number;
        cans_received: number;
        unit_cost: number;
        product: { name: string } | null;
      }[];
      const done = l.status === "received";
      return {
        key: l.id,
        href: adminHref(base, `/purchases/orders/${l.id}`),
        code: l.code,
        type: "Cans",
        what: lines
          .map((i) => i.product?.name)
          .filter(Boolean)
          .join(", "),
        vendor:
          one(l.vendor as unknown as { name: string } | null)?.name ?? "–",
        qty: lines.reduce(
          (n, i) => n + (done ? i.cans_received : i.cans_ordered),
          0,
        ),
        value: lines.reduce(
          (n, i) =>
            n + (done ? i.cans_received : i.cans_ordered) * Number(i.unit_cost),
          0,
        ),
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
        vendor:
          one(o.vendor as unknown as { name: string } | null)?.name ?? "–",
        qty,
        value: qty * Number(o.unit_cost),
        ordered_at: o.ordered_at,
        status: o.status,
      };
    }),
  ].sort((a, b) => b.ordered_at.localeCompare(a.ordered_at));

  const list: PoRow[] = rows.map(({ qty, value, ordered_at, ...r }) => ({
    ...r,
    ordered: fmtDay(ordered_at),
    qty: cans(qty),
    value: value > 0 ? inrExact(Math.round(value * 100) / 100) : "–",
    statusLabel: PO_STATUS[r.status]?.label ?? r.status,
    statusBadge: PO_STATUS[r.status]?.badge ?? "badge",
  }));

  return (
    <>
      <PageHeader
        title="Purchase orders"
        description="Everything DUNC orders starts here: Open, then In progress, then Completed. Only a completed order adds to stock."
      >
        {admin.access.purchases.edit && (
          <AddMenu
            items={[
              {
                href: adminHref(base, "/purchases/orders/new"),
                label: "Cans",
                hint: "Order from the manufacturer",
              },
              {
                href: adminHref(base, "/purchases/sleeves#new-order"),
                label: "Sleeves",
                hint: "Order from the printer",
              },
            ]}
          />
        )}
      </PageHeader>

      <ReorderAlerts
        suggestions={suggestions}
        base={base}
        canEdit={admin.access.purchases.edit}
      />

      {error ? (
        <p
          role="alert"
          className="card border-danger px-4 py-3 text-sm text-danger"
        >
          Purchase orders could not be loaded: {error.message}
        </p>
      ) : rows.length === 0 ? (
        <Empty
          title="No purchase orders yet"
          body="Raise the first one for the cans you are ordering from the manufacturer. Mark it done when the cans arrive, and they enter stock."
          steps={["Add a warehouse, your items and your vendors first.", "Raise a purchase order for cans or for sleeves.", "Mark the order done when the goods arrive. They then go into stock."]}
          action={
            admin.access.purchases.edit
              ? {
                  href: adminHref(base, "/purchases/orders/new"),
                  label: "New purchase order",
                }
              : undefined
          }
        />
      ) : (
        <PurchaseOrderList rows={list} />
      )}
    </>
  );
}
