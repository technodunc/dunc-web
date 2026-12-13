import type { Metadata } from "next";
import Link from "next/link";
import { MasterForm, type FieldDef } from "@/components/admin/MasterForm";
import { PageHeader } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Batches" };

const FIELDS: FieldDef[] = [
  { name: "code", required: true, label: "Batch ID", placeholder: "e.g. NSF2175", span: 4, mono: true, hint: "As printed on the can." },
  { name: "description", label: "Description", placeholder: "Anything worth remembering about this batch", span: 8 },
];

export default async function Batches() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data, error }, { data: lines }] = await Promise.all([
    supabase.from("batches").select("id, code, description, created_at").order("created_at", { ascending: false }),
    supabase.from("lot_items").select("batch_id, lot_id, cans_received, cans_left").not("batch_id", "is", null),
  ]);
  const batches = data ?? [];
  const use = (id: string) => {
    const mine = (lines ?? []).filter((l) => l.batch_id === id);
    return {
      lots: new Set(mine.map((l) => l.lot_id)).size,
      received: mine.reduce((n, l) => n + l.cans_received, 0),
      left: mine.reduce((n, l) => n + l.cans_left, 0),
    };
  };

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Batches"
        description="A batch is one vat at the manufacturer. Several lots, ordered on different days, can come from the same batch. The manufacturing date is set on the lot, not here."
      />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Batches could not be loaded: {error.message}
        </p>
      ) : (
        <>
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-medium">Add a batch</h2>
            <MasterForm kind="batches" row={null} fields={FIELDS} noun="batch" />
          </section>

          <section className="card mt-6">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All batches <span className="font-normal text-muted">· {batches.length}</span>
            </h2>
            {batches.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No batches yet. Add the ID printed on the cans of your first lot.</p>
            ) : (
              <ul>
                {batches.map((b) => {
                  const u = use(b.id);
                  return (
                    <li key={b.id} className="border-b border-line last:border-0">
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                          <span className="font-mono text-sm font-medium">{b.code}</span>
                          <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{b.description}</span>
                          <span className="shrink-0 text-xs text-muted">
                            {u.lots === 0 ? "Not used yet" : `${u.lots} ${u.lots === 1 ? "lot" : "lots"} · ${u.left.toLocaleString("en-IN")} of ${u.received.toLocaleString("en-IN")} cans left`}
                          </span>
                        </summary>
                        <div className="border-t border-line bg-bg px-4 py-4 sm:px-5">
                          <MasterForm kind="batches" row={b} fields={FIELDS} noun="batch" />
                          <Link href={adminHref(base, `/batches/${b.id}`)} className="mt-3 inline-block text-[13px] underline">
                            Trace this batch: lots it came in on and who received it
                          </Link>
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
