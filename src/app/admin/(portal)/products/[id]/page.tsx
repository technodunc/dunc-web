import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/ProductForm";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { PRODUCT_COLUMNS, type ProductRow } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.from("products").select(PRODUCT_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();

  const base = await adminBase();
  return <ProductForm product={data as ProductRow} backHref={adminHref(base, "/products")} />;
}
