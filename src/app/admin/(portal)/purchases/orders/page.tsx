import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, inrExact } from "@/components/admin/ui";
import { adminBase, adminHref, requireAccess } from "@/lib/admin/auth";
import { PO_STATUS, cans, fmtDay, lotToPo } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Cans" };

type Line = {
  cans_ordered: number;
  cans_received: number;
  unit_cost: number;
  product: { name: string } | null;
};

/** The heading of one numbered part of the page. */
function StepHeading({
  n,
  children,
}: {
  n: number;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-line px-4 py-3 sm:px-5">
      <h2 className="flex items-center gap-2.5 text-sm font-medium">
        <span className="steps-dot" aria-hidden>
          {n}
        </span>
        <span>
          <span className="sr-only">Step {n}: </span>
          {children}
        </span>
      </h2>
    </div>
  );
}

// Filled cans from the manufacturer, in the order of the work: raise a
// purchase order, follow it until the cans arrive, then see what is held.
export default async function Cans() {
  const admin = await requireAccess("purchases");
  const canEdit = admin.access.purchases.edit;
  const base = await adminBase();
  const supabase = await createClient();
  const [lots, items, held] = await Promise.all([
    supabase
      .from("lots")
      .select(
        "id, code, status, ordered_at, expected_at, vendor:vendors(name), lot_items(cans_ordered, cans_received, unit_cost, product:items(name))",
      )
      .eq("kind", "purchase")
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("items").select("id, name, sku").order("name"),
    supabase
      .from("lot_items")
      .select("product_id, cans_left")
      .gt("cans_left", 0),
  ]);
  const orders = lots.data ?? [];
  const flavours = items.data ?? [];
  const stock = new Map<string, number>();
  for (const r of held.data ?? [])
    stock.set(r.product_id, (stock.get(r.product_id) ?? 0) + r.cans_left);
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Cans"
        description="Filled cans from the manufacturer. Raise a purchase order, mark it done when the cans arrive, then see them in stock. Completing an order takes one sleeve per can."
      />
      {lots.error ? (
        <p
          role="alert"
          className="card border-danger px-4 py-3 text-sm text-danger"
        >
          Can orders could not be loaded: {lots.error.message}
        </p>
      ) : (
        <>
          <section className="card">
            <StepHeading n={1}>Order cans</StepHeading>
            <div className="p-4 sm:p-5">
              {flavours.length === 0 ? (
                <p className="text-sm text-muted">
                  Add a flavour under{" "}
                  <Link href={adminHref(base, "/items")} className="underline">
                    Items
                  </Link>{" "}
                  first. Then you can order cans of it here.
                </p>
              ) : canEdit ? (
                <>
                  <p className="mb-3 text-[13px] text-muted">
                    One order to the manufacturer, with boxes for each flavour.
                    Nothing enters stock yet.
                  </p>
                  <Link
                    href={adminHref(base, "/purchases/orders/new")}
                    className="btn btn-primary"
                  >
                    <Plus size={16} aria-hidden />
                    Raise purchase order
                  </Link>
                </>
              ) : (
                <p className="text-sm text-muted">You have view access only.</p>
              )}
            </div>
          </section>

          <section className="card mt-6">
            <StepHeading n={2}>
              Purchase orders{" "}
              <span className="font-normal text-muted">· {orders.length}</span>
            </StepHeading>
            {orders.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No purchase orders yet. Raise one in step 1.
              </p>
            ) : (
              <>
                <p className="border-b border-line px-4 py-2.5 text-[13px] text-muted sm:px-5">
                  Open an order to mark it in progress or done. The cans enter
                  stock when it is done.
                </p>
                <ul>
                  {orders.map((l) => {
                    const lines = l.lot_items as unknown as Line[];
                    const done = l.status === "received";
                    const status = lotToPo(l.status);
                    const qty = lines.reduce(
                      (n, i) => n + (done ? i.cans_received : i.cans_ordered),
                      0,
                    );
                    const value = lines.reduce(
                      (n, i) =>
                        n +
                        (done ? i.cans_received : i.cans_ordered) *
                          Number(i.unit_cost),
                      0,
                    );
                    const vendor = one(
                      l.vendor as unknown as { name: string } | null,
                    )?.name;
                    return (
                      <li
                        key={l.id}
                        className="relative flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-3 last:border-0 hover:bg-raised sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">
                            <Link
                              href={adminHref(
                                base,
                                `/purchases/orders/${l.id}`,
                              )}
                              className="font-mono font-medium after:absolute after:inset-0 after:content-['']"
                            >
                              {l.code}
                            </Link>{" "}
                            ·{" "}
                            {lines
                              .map((i) => i.product?.name)
                              .filter(Boolean)
                              .join(", ") || "No flavours"}
                          </p>
                          <p className="truncate text-[13px] text-muted">
                            {cans(qty)} cans
                            {value > 0 &&
                              ` · ${inrExact(Math.round(value * 100) / 100)}`}
                            {vendor && ` · ${vendor}`}
                            {` · ordered ${fmtDay(l.ordered_at)}`}
                            {!done &&
                              l.status !== "cancelled" &&
                              l.expected_at &&
                              ` · expected ${fmtDay(l.expected_at)}`}
                          </p>
                        </div>
                        <span className={PO_STATUS[status]?.badge}>
                          {PO_STATUS[status]?.label ?? status}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          <section className="card mt-6">
            <StepHeading n={3}>
              Can stock{" "}
              <span className="font-normal text-muted">
                · {flavours.length}
              </span>
            </StepHeading>
            {flavours.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No items yet.
              </p>
            ) : (
              <ul>
                {flavours.map((f) => (
                  <li
                    key={f.id}
                    className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{f.name}</p>
                      <p className="truncate font-mono text-[13px] text-muted">
                        {f.sku || "No item ID"}
                      </p>
                    </div>
                    <span className="font-mono text-sm tabular-nums">
                      {cans(stock.get(f.id) ?? 0)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-line px-4 py-2.5 text-[13px] text-muted sm:px-5">
              Cans held in the warehouse, by flavour. For batches and
              best-before dates, open{" "}
              <Link href={adminHref(base, "/inventory")} className="underline">
                Inventory
              </Link>
              .
            </p>
          </section>
        </>
      )}
    </div>
  );
}
