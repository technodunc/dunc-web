import { Download, ExternalLink, File, FileImage, FileSpreadsheet, FileText, FileType, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteDocument } from "@/app/admin/doc-actions";
import { DocUpload } from "@/components/admin/DocUpload";
import { ActionButton } from "@/components/admin/MasterForm";
import { PageHeader } from "@/components/admin/ui";
import { adminBase, adminHref, requireAccess } from "@/lib/admin/auth";
import { DOC_CATEGORIES, type DocKind, KIND_LABEL, fileSize, kindOfExt } from "@/lib/admin/docs";
import { fmtDay, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Docs" };

const ICON: Record<DocKind, typeof File> = { pdf: FileText, image: FileImage, sheet: FileSpreadsheet, word: FileType, file: File };
const SOURCES = { upload: "Uploaded", invoice: "Invoices issued", receipt: "Expense receipts" } as const;
type Source = keyof typeof SOURCES;
type Row = {
  key: string;
  source: Source;
  id: string;
  name: string;
  category: string;
  ref: string;
  note: string;
  date: string;
  kind: DocKind;
  size: number | null;
  by: string;
  open: string;
  download: string;
};

const day = /^\d{4}-\d{2}-\d{2}$/;
const istDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));

// Every document in one table: files uploaded here, invoices and quotations
// issued under Sales, and receipts attached to expenses. Invoices are listed
// only for people who can view Sales, receipts only for those who can view Expenses.
export default async function Docs({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAccess("docs");
  const base = await adminBase();
  const q = await searchParams;
  const text = (q.q ?? "").trim().toLowerCase().slice(0, 80);
  const category = q.category && q.category in DOC_CATEGORIES ? q.category : "";
  const source = q.source && q.source in SOURCES ? (q.source as Source) : "";
  const from = q.from && day.test(q.from) ? q.from : "";
  const to = q.to && day.test(q.to) ? q.to : "";

  const supabase = await createClient();
  const none = Promise.resolve({ data: [] as never[], error: null });
  const [uploads, invoices, receipts] = await Promise.all([
    supabase
      .from("documents")
      .select("id, code, name, category, ref, note, doc_date, path, size_bytes, uploader:users(first_name, last_name)")
      .order("doc_date", { ascending: false })
      .limit(1000),
    admin.access.sales.view
      ? supabase.from("invoices").select("id, number, kind, status, issued_at, snapshot->bill_to->>name").order("issued_at", { ascending: false }).limit(1000)
      : none,
    admin.access.expenses.view
      ? supabase.from("expenses").select("id, name, party, paid_at, receipt_path").not("receipt_path", "is", null).order("paid_at", { ascending: false }).limit(1000)
      : none,
  ]);
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
  const href = (path: string) => adminHref(base, path);

  const rows: Row[] = [
    ...(uploads.data ?? []).map((d): Row => {
      const who = one(d.uploader as unknown as { first_name: string | null; last_name: string | null } | null);
      return {
        key: `u${d.id}`,
        source: "upload",
        id: d.id,
        name: d.name,
        category: d.category,
        ref: d.ref ?? "",
        note: d.note ?? "",
        date: d.doc_date,
        kind: kindOfExt(d.path.split(".").pop() ?? ""),
        size: d.size_bytes,
        by: [who?.first_name, who?.last_name].filter(Boolean).join(" "),
        open: href(`/docs/open/${d.id}`),
        download: href(`/docs/open/${d.id}?dl=1`),
      };
    }),
    ...((invoices.data ?? []) as unknown as { id: string; number: string; kind: string; status: string; issued_at: string; name: string | null }[]).map(
      (i): Row => ({
        key: `i${i.id}`,
        source: "invoice",
        id: i.id,
        name: `${i.kind === "quotation" ? "Quotation" : "Tax invoice"} ${i.number}${i.status === "cancelled" ? " (cancelled)" : ""}`,
        category: "sales",
        ref: i.name ?? "",
        note: "",
        date: istDay(i.issued_at),
        kind: "pdf",
        size: null,
        by: "",
        open: href(`/sales/invoices/${i.id}/pdf`),
        download: href(`/sales/invoices/${i.id}/pdf?download=1`),
      }),
    ),
    ...(receipts.data ?? []).map(
      (e): Row => ({
        key: `r${e.id}`,
        source: "receipt",
        id: e.id,
        name: `Receipt: ${e.name}`,
        category: "expense",
        ref: e.party ?? "",
        note: "",
        date: istDay(e.paid_at),
        kind: kindOfExt((e.receipt_path as string).split(".").pop() ?? ""),
        size: null,
        by: "",
        open: href(`/docs/open/${e.id}?src=receipt`),
        download: href(`/docs/open/${e.id}?src=receipt&dl=1`),
      }),
    ),
  ]
    .filter((r) => !source || r.source === source)
    .filter((r) => !category || r.category === category)
    .filter((r) => (!from || r.date >= from) && (!to || r.date <= to))
    .filter((r) => !text || `${r.name} ${r.ref} ${r.note}`.toLowerCase().includes(text))
    .sort((a, b) => b.date.localeCompare(a.date));
  const error = uploads.error ?? invoices.error ?? receipts.error;
  const filtered = !!(text || category || source || from || to);
  const canEdit = admin.access.docs.edit;

  return (
    <>
      <PageHeader title="Docs" description="Every document in one place: files you upload, invoices issued under Sales and receipts attached to expenses." />

      {canEdit && (
        <details className="card mb-5">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">Upload a document</summary>
          <div className="border-t border-line p-4 sm:p-5">
            <DocUpload today={todayIST()} />
          </div>
        </details>
      )}

      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label htmlFor="f-q" className="field-label">Search</label>
          <input id="f-q" name="q" type="search" defaultValue={q.q ?? ""} className="input" placeholder="Name, reference or note" maxLength={80} />
        </div>
        <div>
          <label htmlFor="f-source" className="field-label">Source</label>
          <select id="f-source" name="source" defaultValue={source} className="input">
            <option value="">All sources</option>
            {Object.entries(SOURCES).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-category" className="field-label">Category</label>
          <select id="f-category" name="category" defaultValue={category} className="input">
            <option value="">All categories</option>
            {Object.entries(DOC_CATEGORIES).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-from" className="field-label">From</label>
          <input id="f-from" name="from" type="date" defaultValue={from} className="input" />
        </div>
        <div>
          <label htmlFor="f-to" className="field-label">To</label>
          <input id="f-to" name="to" type="date" defaultValue={to} className="input" />
        </div>
        <button type="submit" className="btn">Apply</button>
        {filtered && <Link href={href("/docs")} className="btn btn-ghost">Clear</Link>}
      </form>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Documents could not be loaded: {error.message}
        </p>
      ) : rows.length === 0 ? (
        <p className="card px-6 py-14 text-center text-sm text-muted">
          {filtered ? "No documents match these filters." : "No documents yet. Upload a vendor invoice, a lab report or a licence to start."}
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line bg-raised text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Document</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Category</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Reference</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Date</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Size</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const Icon = ICON[r.kind];
                return (
                  <tr key={r.key} className="border-b border-line last:border-0 hover:bg-raised">
                    <td className="max-w-[320px] px-4 py-2.5">
                      <span className="flex items-center gap-2.5">
                        <Icon size={18} className="shrink-0 text-muted" aria-hidden />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{r.name}</span>
                          <span className="block truncate text-xs text-muted">
                            {KIND_LABEL[r.kind]} · {SOURCES[r.source]}
                            {r.by && ` by ${r.by}`}
                            {r.note && ` · ${r.note}`}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[13px]">{DOC_CATEGORIES[r.category] ?? r.category}</td>
                    <td className="max-w-[180px] truncate px-4 py-2.5 text-[13px] text-muted">{r.ref || "–"}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-[13px] text-muted">{fmtDay(r.date)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px] tabular-nums text-muted">{r.size ? fileSize(r.size) : "–"}</td>
                    <td className="px-4 py-2.5">
                      <span className="flex items-center justify-end gap-1">
                        <a href={r.open} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-ghost px-2!" aria-label={`Open ${r.name} in a new tab`} title="Open in a new tab">
                          <ExternalLink size={15} aria-hidden />
                        </a>
                        <a href={r.download} className="btn btn-sm btn-ghost px-2!" aria-label={`Download ${r.name}`} title="Download">
                          <Download size={15} aria-hidden />
                        </a>
                        {canEdit && r.source === "upload" && (
                          <ActionButton
                            action={deleteDocument.bind(null, r.id)}
                            done="Document deleted."
                            confirm={`Delete "${r.name}"? The file is removed and cannot be restored.`}
                            className="btn btn-sm btn-ghost px-2! text-danger"
                            title={`Delete ${r.name}`}
                          >
                            <Trash2 size={15} aria-hidden />
                          </ActionButton>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
