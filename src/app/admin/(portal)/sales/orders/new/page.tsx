import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createOrder } from "@/app/admin/sales-actions";
import { ActionForm, type FieldDef } from "@/components/admin/MasterForm";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { loadPipeline } from "@/lib/admin/pipeline";
import { CHANNELS, MANUAL_CHANNELS } from "@/lib/admin/sales";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New order" };

export default async function NewOrder() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data: customers }, { data: warehouses }, { data: products }, pipeline] = await Promise.all([
    supabase.from("customers").select("id, name, kind, city").order("name").limit(2000),
    supabase.from("warehouses").select("id, name").eq("is_active", true).order("name"),
    supabase.from("items").select("id, name, sku, mrp, gst_percent").order("sort_order").order("name"),
    loadPipeline(),
  ]);

  const fields: FieldDef[] = [
    {
      name: "channel", section: "Order", sectionHint: "Who buys, through which channel, and from which warehouse.",
      label: "Channel",
      type: "select",
      span: 4,
      defaultValue: "b2b",
      options: MANUAL_CHANNELS.map((c) => ({ value: c, label: CHANNELS[c] })),
      hint: "Sampling and replacement leave at zero value.",
    },
    {
      name: "customer_id", required: true, section: "Order",
      label: "Customer",
      type: "select",
      span: 4,
      options: [{ value: "", label: "Choose a customer" }, ...(customers ?? []).map((c) => ({ value: c.id, label: c.city ? `${c.name} · ${c.city}` : c.name }))],
      hint: "Add new ones under Sales, Customers.",
    },
    { name: "warehouse_id", required: true, section: "Order", label: "Ships from", type: "select", span: 4, options: (warehouses ?? []).map((w) => ({ value: w.id, label: w.name })) },
    {
      name: "lines",
      section: "Items",
      sectionHint: "Add one line for each flavour in this order.",
      label: "Items",
      type: "lines",
      lines: {
        items: (products ?? []).map((p) => ({ value: p.id, label: p.name })),
        itemLabel: "Flavour",
        itemSpan: 4,
        addLabel: "Add a flavour",
        fields: [
          { prefix: "cans", label: "Cans", type: "number", placeholder: "0", span: 3 },
          { prefix: "price", label: "Price per can, before GST (₹)", type: "number", placeholder: "0.00", span: 5 },
        ],
        hints: Object.fromEntries(
          (products ?? []).map((p) => {
            const s = pipeline.byProduct[p.id] ?? { sellable: 0, sampling: 0 };
            return [
              p.id,
              {
                cans: `${s.sellable.toLocaleString("en-IN")} to sell${s.sampling ? ` · ${s.sampling.toLocaleString("en-IN")} sampling only` : ""} · a box is 24`,
                price: `MRP ₹${Number(p.mrp)} · GST ${Number(p.gst_percent)}% is added. Ignored for sampling and replacement.`,
              },
            ];
          }),
        ),
      },
    },
    { name: "delivery", section: "Delivery and note", label: "Delivery charge (₹)", type: "number", span: 4, defaultValue: 0 },
    { name: "notes", section: "Delivery and note", label: "Note", span: 8, placeholder: "PO number, who asked, anything agreed" },
    { name: "ship_name", section: "Ship to", sectionHint: "Only for a delivery address that is not the billing address. Leave all of these empty to ship to the billing address.", label: "Name at the delivery address", span: 6 },
    { name: "ship_line1", section: "Ship to", label: "Address line 1", span: 6 },
    { name: "ship_line2", section: "Ship to", label: "Address line 2", span: 4 },
    { name: "ship_city", section: "Ship to", label: "City", span: 3 },
    { name: "ship_state", section: "Ship to", label: "State", span: 3 },
    { name: "ship_pincode", section: "Ship to", label: "PIN code", span: 2, mono: true },
  ];

  return (
    <div className="max-w-3xl">
      <Link href={adminHref(base, "/sales")} className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        Orders
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New order</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        Saved as pending. Nothing leaves stock until you confirm it on the next screen; cans are then taken earliest best-before first.
      </p>
      <section className="card p-4 sm:p-5">
        <ActionForm action={createOrder} fields={fields} submit="Save order" saved="Order saved." steps />
      </section>
    </div>
  );
}
