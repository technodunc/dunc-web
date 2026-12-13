import type { Metadata } from "next";
import { MasterForm, type FieldDef } from "@/components/admin/MasterForm";
import { PageHeader, inr } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

const KIND: Record<string, string> = { b2b: "B2B", d2c: "D2C", sampling: "Sampling" };
const FIELDS: FieldDef[] = [
  {
    name: "kind", section: "Customer",
    label: "Type",
    type: "select",
    span: 3,
    defaultValue: "b2b",
    options: [
      { value: "b2b", label: "B2B (a business)" },
      { value: "d2c", label: "D2C (a person)" },
      { value: "sampling", label: "Sampling (run club, creator)" },
    ],
  },
  { name: "name", required: true, section: "Customer", label: "Name", span: 5, hint: "For a business, the name on its GST registration." },
  { name: "gstin", section: "Customer", label: "GSTIN", span: 4, mono: true, hint: "Leave empty if not registered." },
  { name: "contact_name", section: "Contact", label: "Contact person", span: 4 },
  { name: "phone", section: "Contact", label: "Phone", span: 4 },
  { name: "email", section: "Contact", label: "Email", span: 4 },
  { name: "line1", section: "Billing address", sectionHint: "Printed on the invoice. The state decides the GST type.", label: "Billing address line 1", span: 6 },
  { name: "line2", section: "Billing address", label: "Billing address line 2", span: 6 },
  { name: "city", section: "Billing address", label: "City", span: 4 },
  { name: "state", section: "Billing address", label: "State", span: 4, defaultValue: "Karnataka", hint: "Decides CGST + SGST or IGST." },
  { name: "pincode", section: "Billing address", label: "PIN code", span: 4, mono: true },
  { name: "notes", section: "Billing address", label: "Notes", span: 12 },
];

export default async function Customers() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data, error }, { data: orders }] = await Promise.all([
    supabase.from("customers").select("id, kind, name, contact_name, email, phone, gstin, line1, line2, city, state, pincode, notes").order("name").limit(1000),
    supabase.from("orders").select("customer_id, total").in("status", ["confirmed", "dispatched", "delivered"]).limit(10000),
  ]);
  const rows = data ?? [];
  const stat = (id: string) => {
    const mine = (orders ?? []).filter((o) => o.customer_id === id);
    return { count: mine.length, value: mine.reduce((n, o) => n + Number(o.total), 0) };
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Customers" description="Who you bill. Website buyers are added here automatically when they pay." />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Customers could not be loaded: {error.message}
        </p>
      ) : (
        <>
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-medium">Add a customer</h2>
            <MasterForm kind="customers" row={null} fields={FIELDS} noun="customer" steps />
          </section>
          <section className="card mt-6">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All customers <span className="font-normal text-muted">· {rows.length}</span>
            </h2>
            {rows.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No customers yet.</p>
            ) : (
              <ul>
                {rows.map((c) => {
                  const s = stat(c.id);
                  return (
                    <li key={c.id} className="border-b border-line last:border-0">
                      <details className="group">
                        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                          <span className="text-sm font-medium">{c.name}</span>
                          <span className="badge">{KIND[c.kind] ?? c.kind}</span>
                          <span className="min-w-0 flex-1 truncate text-[13px] text-muted">
                            {[c.city, c.state].filter(Boolean).join(", ") || "No address"}
                            {c.gstin && <span className="font-mono"> · {c.gstin}</span>}
                          </span>
                          <span className="text-xs text-muted">
                            {s.count === 0 ? "No orders" : `${s.count} ${s.count === 1 ? "order" : "orders"} · ${inr(Math.round(s.value))}`}
                          </span>
                        </summary>
                        <div className="border-t border-line bg-bg px-4 py-4 sm:px-5">
                          <MasterForm kind="customers" row={c} fields={FIELDS} noun="customer" />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
