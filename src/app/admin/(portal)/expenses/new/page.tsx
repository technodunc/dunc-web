import type { Metadata } from "next";
import { ExpenseForm, type Category } from "@/components/admin/ExpenseForms";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New transaction" };

export default async function NewExpense() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data }, { data: vendors }] = await Promise.all([
    supabase.from("expense_categories").select("id, name, emoji").order("name"),
    supabase.from("expense_vendors").select("name").order("name"),
  ]);
  return (
    <ExpenseForm
      expense={null}
      categories={(data ?? []) as Category[]}
      backHref={adminHref(base, "/expenses")}
      vendors={(vendors ?? []).map((v) => v.name)}
      categoriesHref={adminHref(base, "/expenses/categories")}
      vendorsHref={adminHref(base, "/expenses/vendors")}
      receiptUrl={null}
      now={new Date().toISOString()}
    />
  );
}
