import type { Metadata } from "next";
import { ProductForm } from "@/components/admin/ProductForm";
import { createClient } from "@/lib/supabase/server";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "New product" };

export default async function NewProduct() {
  await requireAdmin();
  const base = await adminBase();
  const { data: sleeves } = await (await createClient()).from("sleeves").select("id, code").order("code");
  return <ProductForm product={null} facts={null} sleeves={sleeves ?? []} backHref={adminHref(base, "/products")} />;
}
