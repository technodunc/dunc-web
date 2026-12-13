import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { receiveReturn } from "@/app/admin/stock-actions";
import { ActionForm, type FieldDef } from "@/components/admin/MasterForm";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Receive a return" };

export default async function ReceiveReturn() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data: customers }, { data: warehouses }, { data: products }, { data: batches }] = await Promise.all([
    supabase.from("customers").select("id, name, city").eq("kind", "b2b").order("name").limit(2000),
    supabase.from("warehouses").select("id, name").eq("is_active", true).order("name"),
    supabase.from("items").select("id, name").order("sort_order").order("name"),
    supabase.from("batches").select("id, code").order("code", { ascending: false }).limit(500),
  ]);
  const batchOptions = [{ value: "", label: "Choose a batch" }, ...(batches ?? []).map((b) => ({ value: b.id, label: b.code }))];

  const fields: FieldDef[] = [
    {
      name: "customer_id", required: true, section: "Return",
      label: "Returned by",
      type: "select",
      span: 5,
      options: [{ value: "", label: "Choose a B2B customer" }, ...(customers ?? []).map((c) => ({ value: c.id, label: c.city ? `${c.name} · ${c.city}` : c.name }))],
    },
    { name: "warehouse_id", required: true, section: "Return", label: "Received at", type: "select", span: 4, options: (warehouses ?? []).map((w) => ({ value: w.id, label: w.name })) },
    { name: "received_at", required: true, section: "Return", label: "Received on", type: "date", span: 3, defaultValue: todayIST() },
    {
      name: "returned",
      section: "Cans returned",
      sectionHint: "Add one line for each flavour that came back. Read the batch and date from the cans.",
      label: "Cans returned",
      type: "lines",
      lines: {
        items: (products ?? []).map((p) => ({ value: p.id, label: p.name })),
        itemLabel: "Flavour",
        itemSpan: 3,
        addLabel: "Add a flavour",
        fields: [
          { prefix: "cans", label: "Cans", type: "number", placeholder: "0", span: 2 },
          { prefix: "batch", label: "Batch on the cans", type: "select", options: batchOptions, span: 4 },
          { prefix: "mfg", label: "Made on", type: "date", span: 3 },
        ],
      },
    },
    { name: "note", section: "Reason", label: "Note", span: 12, placeholder: "Why it came back" },
  ];

  return (
    <div className="max-w-3xl">
      <Link href={adminHref(base, "/inventory")} className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        Stock
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Receive a return</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        Unsold stock a B2B customer sends back. It is kept for sampling only and is never sold again. Cans past their best-before date are refused: discard them.
        Send fresh cans with a Replacement order under Sales.
      </p>
      <section className="card p-4 sm:p-5">
        <ActionForm action={receiveReturn} fields={fields} submit="Receive return" saved="Return received. It is sampling-only stock." />
      </section>
    </div>
  );
}
