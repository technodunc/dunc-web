import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createLot } from "@/app/admin/stock-actions";
import { ActionForm, type FieldDef } from "@/components/admin/MasterForm";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { CANS_PER_BOX, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New lot" };

export default async function NewLot() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data: products }, { data: warehouses }, { data: vendors }] = await Promise.all([
    supabase.from("products").select("id, name, sku").order("sort_order").order("name"),
    supabase.from("warehouses").select("id, name").eq("is_active", true).order("name"),
    supabase.from("expense_vendors").select("id, name, kind").order("name"),
  ]);
  const makers = (vendors ?? []).filter((v) => v.kind === "manufacturer");

  const fields: FieldDef[] = [
    {
      name: "warehouse_id",
      label: "Arrives at",
      type: "select",
      span: 4,
      options: (warehouses ?? []).map((w) => ({ value: w.id, label: w.name })),
    },
    {
      name: "vendor_id",
      label: "Manufacturer",
      type: "select",
      span: 4,
      options: [{ value: "", label: "Not recorded" }, ...(makers.length ? makers : (vendors ?? [])).map((v) => ({ value: v.id, label: v.name }))],
      hint: "Saved under Expenses, Vendors.",
    },
    { name: "ordered_at", label: "Ordered on", type: "date", span: 4, defaultValue: todayIST() },
    ...(products ?? []).map(
      (p): FieldDef => ({
        name: `boxes_${p.id}`,
        label: `${p.name}: boxes`,
        type: "number",
        span: 4,
        placeholder: "0",
        hint: `${p.sku} · ${CANS_PER_BOX} cans per box`,
      }),
    ),
    { name: "note", label: "Note", span: 12, placeholder: "Purchase order number, anything agreed with the manufacturer" },
  ];

  return (
    <div className="max-w-3xl">
      <Link href={adminHref(base, "/inventory/lots")} className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        Lots
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New lot</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        One order to the manufacturer. Enter boxes per flavour; a box is always {CANS_PER_BOX} cans of one flavour. The batch ID and manufacturing date are
        entered when the lot arrives.
      </p>
      <section className="card p-4 sm:p-5">
        <ActionForm action={createLot} fields={fields} submit="Place lot" saved="Lot placed." />
      </section>
    </div>
  );
}
