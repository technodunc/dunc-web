import type { Metadata } from "next";
import { ProductForm } from "@/components/admin/ProductForm";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "New product" };

export default async function NewProduct() {
  await requireAdmin();
  const base = await adminBase();
  return <ProductForm product={null} backHref={adminHref(base, "/products")} />;
}
