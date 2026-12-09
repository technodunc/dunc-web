import { Download } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { todayIST } from "@/lib/admin/stock";

export const metadata: Metadata = { title: "Exports" };

const FILES = [
  ["sales-register", "Sales register", "One row per line of every tax invoice: party, GSTIN, HSN, batch, taxable value, CGST, SGST, IGST. For GST returns and Tally sales vouchers."],
  ["b2b-ledger", "B2B party ledger", "For each B2B customer: invoices as debits, payments received as credits."],
  ["d2c-summary", "D2C sales, consolidated", "Website and WhatsApp orders added up per day, place of supply and GST rate."],
  ["payments", "Payments received", "Every payment with the Razorpay fee, the GST on the fee and the net amount, to match against bank settlements."],
  ["stock-movements", "Stock movements", "The stock ledger: every can in and out, with lot, batch and order."],
  ["expenses", "Expenses", "Every expense and other income entry."],
] as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default async function Exports({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const base = await adminBase();
  const q = await searchParams;
  const today = todayIST();
  const to = q.to && DAY.test(q.to) ? q.to : today;
  const from = q.from && DAY.test(q.from) && q.from <= to ? q.from : `${to.slice(0, 8)}01`;

  return (
    <div className="max-w-3xl">
      <PageHeader title="Exports" description="CSV files for the accountant. They open in Excel and import into Tally. Dates are in India time." />
      <form method="get" className="card mb-6 flex flex-wrap items-end gap-3 p-4 sm:p-5">
        <div>
          <label htmlFor="x-from" className="field-label">From</label>
          <input id="x-from" name="from" type="date" defaultValue={from} max={today} className="input" />
        </div>
        <div>
          <label htmlFor="x-to" className="field-label">To</label>
          <input id="x-to" name="to" type="date" defaultValue={to} max={today} className="input" />
        </div>
        <button type="submit" className="btn btn-primary">Set dates</button>
        <p className="w-full text-xs text-muted">
          Files below cover {from} to {to}, both days included.
        </p>
      </form>
      <ul className="card divide-y divide-line">
        {FILES.map(([kind, title, body]) => (
          <li key={kind} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{title}</p>
              <p className="mt-0.5 text-[13px] text-muted">{body}</p>
            </div>
            <a href={`${adminHref(base, `/sales/exports/${kind}`)}?from=${from}&to=${to}`} className="btn shrink-0" download>
              <Download size={15} aria-hidden />
              CSV
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
