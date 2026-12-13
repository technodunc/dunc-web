import type { Metadata } from "next";
import { MasterForm, type FieldDef } from "@/components/admin/MasterForm";
import { PageHeader } from "@/components/admin/ui";
import { requireAccess } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Vendors" };

const KIND: Record<string, string> = {
  manufacturer: "Manufacturer",
  sleeve: "Sleeve printer",
  packaging: "Packaging",
  logistics: "Logistics",
  service: "Service",
  other: "Other",
};
const FIELDS: FieldDef[] = [
  { name: "name", required: true, section: "Vendor", label: "Name", span: 5 },
  {
    name: "kind",
    section: "Vendor",
    label: "Type",
    type: "select",
    span: 3,
    defaultValue: "manufacturer",
    options: Object.entries(KIND).map(([value, label]) => ({ value, label })),
  },
  {
    name: "gstin",
    section: "Vendor",
    label: "GSTIN",
    span: 4,
    mono: true,
    hint: "Leave empty if not registered.",
  },
  {
    name: "contact_person",
    section: "Contact",
    label: "Contact person",
    span: 4,
  },
  { name: "phone", section: "Contact", label: "Phone", span: 4 },
  { name: "email", section: "Contact", label: "Email", span: 4 },
  {
    name: "details",
    section: "Contact",
    label: "Notes",
    span: 12,
    placeholder: "What they supply, payment terms",
  },
];

// One list of everyone DUNC buys from. Purchase orders pick the manufacturer
// or the sleeve printer from it; Expenses suggests the same names.
export default async function Vendors() {
  const admin = await requireAccess("purchases");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vendors")
    .select("id, name, kind, contact_person, phone, email, gstin, details")
    .order("name")
    .limit(1000);
  const vendors = data ?? [];
  const canEdit = admin.access.purchases.edit;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Vendors"
        description="Everyone DUNC buys from. The type decides where a vendor is offered: manufacturers on can orders, sleeve printers on sleeve orders."
      />
      {error ? (
        <p
          role="alert"
          className="card border-danger px-4 py-3 text-sm text-danger"
        >
          Vendors could not be loaded: {error.message}
        </p>
      ) : (
        <>
          {canEdit && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-3 text-sm font-medium">Add a vendor</h2>
              <MasterForm
                kind="vendors"
                row={null}
                fields={FIELDS}
                noun="vendor"
              />
            </section>
          )}
          <section className="card mt-6">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All vendors{" "}
              <span className="font-normal text-muted">· {vendors.length}</span>
            </h2>
            {vendors.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No vendors yet. Add the manufacturer and the sleeve printer
                first.
              </p>
            ) : (
              <ul>
                {vendors.map((v) => (
                  <li key={v.id} className="border-b border-line last:border-0">
                    <details>
                      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {v.name}
                          </p>
                          <p className="truncate text-[13px] text-muted">
                            {[v.contact_person, v.phone, v.email, v.gstin]
                              .filter(Boolean)
                              .join(" · ") ||
                              v.details ||
                              "No contact details"}
                          </p>
                        </div>
                        <span className="badge">{KIND[v.kind] ?? v.kind}</span>
                      </summary>
                      {canEdit && (
                        <div className="border-t border-line bg-bg px-4 py-4 sm:px-5">
                          <MasterForm
                            kind="vendors"
                            row={v}
                            fields={FIELDS}
                            noun="vendor"
                          />
                        </div>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
              Deleting a vendor changes no purchase order and no expense; each
              keeps what it was saved with.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
