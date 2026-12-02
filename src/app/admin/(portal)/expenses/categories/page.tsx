import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteCategory } from "@/app/admin/expense-actions";
import { CategoryForm, type Category } from "@/components/admin/ExpenseForms";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Expense categories" };

export default async function Categories() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const { data, error } = await supabase.from("expense_categories").select("id, name, emoji").order("name");
  const categories = (data ?? []) as Category[];

  return (
    <div className="max-w-2xl">
      <Link href={adminHref(base, "/expenses")} className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        Expenses
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
      <p className="mb-6 mt-1 text-sm text-muted">The types a transaction can have. Each has a name and an emoji.</p>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Categories could not be loaded: {error.message}
        </p>
      ) : (
        <>
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-medium">Add a category</h2>
            <CategoryForm category={null} />
          </section>

          <section className="card mt-6">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All categories <span className="font-normal text-muted">· {categories.length}</span>
            </h2>
            {categories.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No categories yet. Add the first one above.</p>
            ) : (
              <ul>
                {categories.map((c) => (
                  <li key={c.id} className="border-b border-line px-4 py-3 last:border-0 sm:px-5">
                    <CategoryForm category={c} deleteAction={deleteCategory.bind(null, c.id)} />
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
              Deleting a category keeps its transactions; they show as having no category.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
