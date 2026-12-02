import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExpenseForm, type Category, type Expense } from "@/components/admin/ExpenseForms";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit transaction" };

export default async function EditExpense({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const [{ data }, { data: categories }, { data: vendors }] = await Promise.all([
    supabase
      .from("expenses")
      .select("id, name, direction, category_id, amount, party, paid_at, receipt_path, notes")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("expense_categories").select("id, name, emoji").order("name"),
    supabase.from("expense_vendors").select("name").order("name"),
  ]);
  if (!data) notFound();
  const expense = { ...data, amount: Number(data.amount) } as Expense;

  // Receipts are private: the browser gets a link that works for one hour.
  let receiptUrl: string | null = null;
  if (expense.receipt_path) {
    const signed = await supabase.storage.from("receipts").createSignedUrl(expense.receipt_path, 3600);
    receiptUrl = signed.data?.signedUrl ?? null;
  }

  const base = await adminBase();
  return (
    <ExpenseForm
      expense={expense}
      categories={(categories ?? []) as Category[]}
      backHref={adminHref(base, "/expenses")}
      vendors={(vendors ?? []).map((v) => v.name)}
      categoriesHref={adminHref(base, "/expenses/categories")}
      vendorsHref={adminHref(base, "/expenses/vendors")}
      receiptUrl={receiptUrl}
      now={new Date().toISOString()}
    />
  );
}
