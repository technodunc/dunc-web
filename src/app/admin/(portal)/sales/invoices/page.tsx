import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader, fmtDateTime, inrExact } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Invoices" };

export default async function Invoices() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id, number, kind, status, issued_at, place_of_supply, taxable, tax, total, order_id, snapshot->bill_to->>name, order:orders(number)")
    .order("issued_at", { ascending: false })
    .limit(500);
  const rows = (data ?? []) as unknown as {
    id: string; number: string; kind: string; status: string; issued_at: string; place_of_supply: string; taxable: number; tax: number; total: number; order_id: string; name: string | null; order: { number: string } | null;
  }[];

  return (
    <>
      <PageHeader title="Invoices" description="Tax invoices (DW series) and quotations (DQ series). Issue them from an order." />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Invoices could not be loaded: {error.message}
        </p>
      ) : rows.length === 0 ? (
        <Empty title="No documents yet" body="Open an order, confirm it, then press Issue tax invoice." steps={["Open an order under Sales, Orders.", "Confirm the order.", "Select Issue tax invoice. The invoice shows here."]} action={{ href: adminHref(base, "/sales"), label: "Go to orders" }} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line bg-raised text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Number</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Customer</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Order</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Place of supply</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Taxable</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Tax</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Total</th>
                <th scope="col" className="px-4 py-2.5"><span className="sr-only">Download</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className={`border-b border-line last:border-0 ${d.status === "cancelled" ? "opacity-60" : ""}`}>
                  <td className="px-4 py-2.5">
                    <p className={`font-mono text-[13px] font-medium ${d.status === "cancelled" ? "line-through" : ""}`}>{d.number}</p>
                    <p className="text-xs text-muted">
                      {d.kind === "tax_invoice" ? "Tax invoice" : "Quotation"} · {fmtDateTime(d.issued_at)}
                      {d.status === "cancelled" && " · cancelled"}
                    </p>
                  </td>
                  <td className="max-w-52 truncate px-4 py-2.5">{d.name ?? "–"}</td>
                  <td className="px-4 py-2.5">
                    <Link href={adminHref(base, `/sales/orders/${d.order_id}`)} className="font-mono text-[13px] underline">
                      {d.order?.number}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-[13px]">{d.place_of_supply}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{inrExact(Number(d.taxable))}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{inrExact(Number(d.tax))}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{inrExact(Number(d.total))}</td>
                  <td className="px-4 py-2.5 text-right">
                    <a href={adminHref(base, `/sales/invoices/${d.id}/pdf`)} className="btn btn-sm" target="_blank" rel="noreferrer" aria-label={`Download ${d.number} as PDF`}>
                      <Download size={14} aria-hidden />
                      PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
