import type { Metadata } from "next";
import { MasterForm, type FieldDef } from "@/components/admin/MasterForm";
import { PageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Warehouses" };

const FIELDS: FieldDef[] = [
  { name: "name", required: true, section: "Warehouse", label: "Name", placeholder: "e.g. Bengaluru main", span: 6 },
  { name: "is_active", section: "Warehouse", label: "In use", type: "checkbox", span: 6 },
  { name: "line1", section: "Address", label: "Address line 1", span: 6 },
  { name: "line2", section: "Address", label: "Address line 2", span: 6 },
  { name: "city", required: true, section: "Address", label: "City", span: 4 },
  { name: "state", required: true, section: "Address", label: "State", span: 4, defaultValue: "Karnataka" },
  { name: "pincode", section: "Address", label: "PIN code", span: 4, mono: true },
  {
    name: "pin_prefixes", section: "Delivery area",
    label: "Delivers to PIN codes starting with",
    span: 12,
    mono: true,
    placeholder: "560, 562",
    hint: "Separate with commas. 560 covers every PIN from 560000 to 560999. A full 6-digit PIN also works.",
  },
];

export default async function Warehouses() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("warehouses")
    .select("id, name, line1, line2, city, state, pincode, pin_prefixes, is_active")
    .order("name");
  const rows = (data ?? []).map((w) => ({ ...w, pin_prefixes: (w.pin_prefixes as string[]).join(", ") }));

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Warehouses"
        description="Where lots arrive and orders ship from. The shop accepts an order only if a warehouse in use delivers to its PIN code."
      />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Warehouses could not be loaded: {error.message}
        </p>
      ) : (
        <>
          <section className="card">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All warehouses <span className="font-normal text-muted">· {rows.length}</span>
            </h2>
            <ul>
              {rows.map((w) => (
                <li key={w.id} className="border-b border-line last:border-0">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                      <span className="text-sm font-medium">{w.name}</span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-muted">
                        {[w.city, w.state].filter(Boolean).join(", ")} · delivers to {w.pin_prefixes || "nowhere yet"}
                      </span>
                      {w.is_active ? <span className="badge badge-success">In use</span> : <span className="badge">Off</span>}
                    </summary>
                    <div className="border-t border-line bg-bg px-4 py-4 sm:px-5">
                      <MasterForm kind="warehouses" row={w} fields={FIELDS} noun="warehouse" />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>

          <section className="card mt-6 p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-medium">Add a warehouse</h2>
            <MasterForm kind="warehouses" row={null} fields={FIELDS} noun="warehouse" />
          </section>
        </>
      )}
    </div>
  );
}
