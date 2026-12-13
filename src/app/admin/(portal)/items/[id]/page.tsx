import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm, type ProductFacts } from "@/components/admin/ProductForm";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { PRODUCT_COLUMNS, type ProductRow } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit item" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const [{ data }, { data: facts }, { data: sleeves }] = await Promise.all([
    supabase.from("items").select(PRODUCT_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("items").select("sku, sleeve_id, hsn_code, gst_percent, mrp, can_ml, shelf_life_months, reorder_at, reorder_qty").eq("id", id).maybeSingle(),
    supabase.from("sleeves").select("id, code").order("code"),
  ]);
  if (!data) notFound();

  const base = await adminBase();
  return (
    <ProductForm
      product={data as ProductRow}
      facts={facts ? ({ ...facts, gst_percent: Number(facts.gst_percent) } as ProductFacts) : null}
      sleeves={sleeves ?? []}
      backHref={adminHref(base, "/items")}
    />
  );
}
