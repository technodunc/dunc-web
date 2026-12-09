import type { Metadata } from "next";
import { addSleeveMovement } from "@/app/admin/master-actions";
import { ActionForm, MasterForm, type FieldDef } from "@/components/admin/MasterForm";
import { PageHeader, fmtDateTime } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sleeves" };

const FIELDS: FieldDef[] = [
  { name: "code", label: "Sleeve ID", placeholder: "e.g. SLV-MM-001", span: 4, mono: true },
  { name: "description", label: "Description", placeholder: "e.g. Mint Mojito 250 ml heat sleeve", span: 5 },
  { name: "low_at", label: "Alert at or below", type: "number", span: 3, defaultValue: 2000 },
];

const KIND: Record<string, string> = { received: "Received", used: "Used on cans", wasted: "Wasted", adjust: "Correction" };

export default async function Sleeves() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data, error }, { data: stock }, { data: products }, { data: vendors }, { data: moves }] = await Promise.all([
    supabase.from("sleeves").select("id, code, description, low_at").order("code"),
    supabase.from("sleeve_stock").select("sleeve_id, qty"),
    supabase.from("products").select("name, sleeve_id").not("sleeve_id", "is", null),
    supabase.from("expense_vendors").select("id, name, kind").order("name"),
    supabase
      .from("sleeve_movements")
      .select("id, sleeve_id, kind, qty, note, created_at")
      .order("created_at", { ascending: false })
      .limit(400),
  ]);
  const sleeves = data ?? [];
  const qty = (id: string) => stock?.find((s) => s.sleeve_id === id)?.qty ?? 0;

  const moveFields: FieldDef[] = [
    {
      name: "kind",
      label: "What happened",
      type: "select",
      span: 4,
      options: [
        { value: "received", label: "Received from the printer (adds)" },
        { value: "wasted", label: "Wasted at the factory (removes)" },
        { value: "adjust", label: "Correction after a count (+ or −)" },
      ],
    },
    { name: "qty", label: "Quantity", type: "number", span: 3, placeholder: "15000" },
    {
      name: "vendor_id",
      label: "Vendor (if received)",
      type: "select",
      span: 5,
      options: [{ value: "", label: "Not recorded" }, ...(vendors ?? []).map((v) => ({ value: v.id, label: v.name }))],
    },
    { name: "note", label: "Note", span: 12, placeholder: "Invoice number, reason for the correction…" },
  ];

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Sleeves"
        description="The printed wrap around each can. Receiving a lot takes one sleeve per can automatically. Record new print runs and wastage here."
      />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Sleeves could not be loaded: {error.message}
        </p>
      ) : (
        <>
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-medium">Add a sleeve</h2>
            <MasterForm kind="sleeves" row={null} fields={FIELDS} noun="sleeve" />
          </section>

          <section className="card mt-6">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All sleeves <span className="font-normal text-muted">· {sleeves.length}</span>
            </h2>
            {sleeves.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No sleeves yet. Add one for each flavour, then link it on the product.
              </p>
            ) : (
              <ul>
                {sleeves.map((s) => {
                  const have = qty(s.id);
                  const used = (products ?? []).filter((p) => p.sleeve_id === s.id).map((p) => p.name);
                  const history = (moves ?? []).filter((m) => m.sleeve_id === s.id).slice(0, 8);
                  return (
                    <li key={s.id} className="border-b border-line last:border-0">
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-sm font-medium">{s.code}</p>
                            <p className="truncate text-[13px] text-muted">
                              {s.description || "No description"} · {used.length ? `on ${used.join(", ")}` : "not linked to a product"}
                            </p>
                          </div>
                          {have <= s.low_at ? (
                            <span className="badge badge-warn">{have.toLocaleString("en-IN")} · low</span>
                          ) : (
                            <span className="font-mono text-sm tabular-nums">{have.toLocaleString("en-IN")}</span>
                          )}
                        </summary>
                        <div className="space-y-6 border-t border-line bg-bg px-4 py-4 sm:px-5">
                          <div>
                            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Record a change in stock</h3>
                            <ActionForm action={addSleeveMovement} fields={moveFields} submit="Record" saved="Sleeve stock updated." resetOnSave>
                              <input type="hidden" name="sleeve_id" value={s.id} />
                            </ActionForm>
                          </div>
                          <div>
                            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Latest changes</h3>
                            {history.length === 0 ? (
                              <p className="text-[13px] text-muted">Nothing recorded yet.</p>
                            ) : (
                              <ul className="card divide-y divide-line">
                                {history.map((m) => (
                                  <li key={m.id} className="flex items-baseline gap-3 px-3 py-2 text-[13px]">
                                    <span className={`w-20 shrink-0 text-right font-mono tabular-nums ${m.qty > 0 ? "text-success" : ""}`}>
                                      {m.qty > 0 ? "+" : "−"}
                                      {Math.abs(m.qty).toLocaleString("en-IN")}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate">
                                      {KIND[m.kind] ?? m.kind}
                                      {m.note && <span className="text-muted"> · {m.note}</span>}
                                    </span>
                                    <span className="shrink-0 text-xs text-muted">{fmtDateTime(m.created_at)}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div>
                            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Details</h3>
                            <MasterForm kind="sleeves" row={s} fields={FIELDS} noun="sleeve" />
                          </div>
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
