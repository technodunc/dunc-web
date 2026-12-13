import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createLot } from "@/app/admin/stock-actions";
import { ActionForm, type FieldDef } from "@/components/admin/MasterForm";
import { adminBase, adminHref, requireAccess } from "@/lib/admin/auth";
import { CANS_PER_BOX, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New purchase order" };

export default async function NewLot({
  searchParams,
}: {
  searchParams: Promise<{ item?: string; cans?: string }>;
}) {
  await requireAccess("purchases", "edit");
  // Filled in when the order comes from an approved reorder suggestion.
  const { item, cans: wanted } = await searchParams;
  const boxesWanted = Math.ceil((Number(wanted) || 0) / CANS_PER_BOX);
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data: products }, { data: warehouses }, { data: vendors }] =
    await Promise.all([
      supabase
        .from("items")
        .select("id, name, sku")
        .order("sort_order")
        .order("name"),
      supabase
        .from("warehouses")
        .select("id, name")
        .eq("is_active", true)
        .order("name"),
      supabase.from("vendors").select("id, name, kind").order("name"),
    ]);
  const makers = (vendors ?? []).filter((v) => v.kind === "manufacturer");

  const fields: FieldDef[] = [
    {
      name: "warehouse_id",
      required: true,
      section: "Order",
      sectionHint: "Where the cans go, who makes them, and when.",
      label: "Arrives at",
      type: "select",
      span: 4,
      options: (warehouses ?? []).map((w) => ({ value: w.id, label: w.name })),
    },
    {
      name: "vendor_id",
      section: "Order",
      label: "Manufacturer",
      type: "select",
      span: 4,
      options: [
        { value: "", label: "Not recorded" },
        ...(makers.length ? makers : (vendors ?? [])).map((v) => ({
          value: v.id,
          label: v.name,
        })),
      ],
      hint: "Saved under Purchases, Vendors.",
    },
    {
      name: "ordered_at",
      required: true,
      section: "Order",
      label: "Ordered on",
      type: "date",
      span: 2,
      defaultValue: todayIST(),
    },
    {
      name: "expected_at",
      section: "Order",
      label: "Expected on",
      type: "date",
      span: 2,
    },
    {
      name: "lines",
      section: "Cans",
      sectionHint: `Add one line for each flavour in this order. A box is always ${CANS_PER_BOX} cans of one flavour.`,
      label: "Cans",
      type: "lines",
      lines: {
        items: (products ?? []).map((p) => ({ value: p.id, label: p.name })),
        itemLabel: "Flavour",
        itemSpan: 4,
        addLabel: "Add a flavour",
        fields: [
          { prefix: "boxes", label: "Boxes", type: "number", placeholder: "0", span: 3 },
          { prefix: "cost", label: "Price per can (₹, before GST)", type: "number", placeholder: "0", span: 5 },
        ],
        hints: Object.fromEntries(
          (products ?? []).map((p) => [p.id, { boxes: `${p.sku} · ${CANS_PER_BOX} cans per box`, cost: "Used for purchase value and gross profit." }]),
        ),
        start: item && boxesWanted > 0 ? { item, values: { boxes: boxesWanted } } : undefined,
      },
    },
    {
      name: "note",
      section: "Note",
      label: "Note",
      span: 12,
      placeholder:
        "Purchase order number, anything agreed with the manufacturer",
    },
  ];

  return (
    <div className="max-w-3xl">
      <Link
        href={adminHref(base, "/purchases/orders")}
        className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"
      >
        <ArrowLeft size={14} aria-hidden />
        Cans
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">
        New purchase order for cans
      </h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        One order to the manufacturer. It starts as Open and does not change
        stock. Enter boxes per flavour; a box is always {CANS_PER_BOX} cans of
        one flavour. The batch ID and manufacturing date are entered when you
        mark the order done.
      </p>
      <section className="card p-4 sm:p-5">
        <ActionForm
          steps
          action={createLot}
          fields={fields}
          submit="Raise purchase order"
          saved="Purchase order raised."
        />
      </section>
    </div>
  );
}
