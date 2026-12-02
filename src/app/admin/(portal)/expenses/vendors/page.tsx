import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteVendor } from "@/app/admin/expense-actions";
import { VendorForm, type Vendor } from "@/components/admin/ExpenseForms";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Saved vendors" };

export default async function Vendors() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const { data, error } = await supabase.from("expense_vendors").select("id, name, details").order("name");
  const vendors = (data ?? []) as Vendor[];

  return (
    <div className="max-w-3xl">
      <Link href={adminHref(base, "/expenses")} className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        Expenses
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Saved vendors</h1>
      <p className="mb-6 mt-1 text-sm text-muted">People and businesses you pay or get paid by often. They show up as suggestions when you add a transaction.</p>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          {error.code === "PGRST205" || error.code === "42P01"
            ? "The vendors table does not exist yet. Run supabase/migrations/0004_expense_vendors.sql in the Supabase SQL editor."
            : `Vendors could not be loaded: ${error.message}`}
        </p>
      ) : (
        <>
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-medium">Add a vendor</h2>
            <VendorForm vendor={null} />
          </section>

          <section className="card mt-6">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All vendors <span className="font-normal text-muted">· {vendors.length}</span>
            </h2>
            {vendors.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No saved vendors yet. Add the first one above.</p>
            ) : (
              <ul>
                {vendors.map((c) => (
                  <li key={c.id} className="border-b border-line px-4 py-3 last:border-0 sm:px-5">
                    <VendorForm vendor={c} deleteAction={deleteVendor.bind(null, c.id)} />
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
              Deleting a vendor changes no transaction; each keeps the name it was saved with.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
