import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader, fmtDate, inrExact } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { CHANNELS, ORDER_STATUS, PAYMENT_STATUS } from "@/lib/admin/sales";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Orders" };

type Row = {
  id: string;
  number: string;
  channel: string;
  status: string;
  payment_status: string;
  bill_to: { name?: string; city?: string } | null;
  total: number;
  created_at: string;
  order_items: { cans: number }[];
};

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const base = await adminBase();
  const q = await searchParams;
  const channel = q.channel && q.channel in CHANNELS ? q.channel : "";
  const status = q.status && q.status in ORDER_STATUS ? q.status : "";
  const supabase = await createClient();
  let query = supabase
    .from("orders")
    .select("id, number, channel, status, payment_status, bill_to, total, created_at, order_items(cans)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (channel) query = query.eq("channel", channel);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const newHref = adminHref(base, "/sales/orders/new");

  return (
    <>
      <PageHeader title="Orders" description="Every order from the website, WhatsApp, B2B, sampling and replacements.">
        <Link href={newHref} className="btn btn-primary">
          <Plus size={16} aria-hidden />
          New order
        </Link>
      </PageHeader>

      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="f-channel" className="field-label">Channel</label>
          <select id="f-channel" name="channel" defaultValue={channel} className="input min-w-36">
            <option value="">All channels</option>
            {Object.entries(CHANNELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-status" className="field-label">Status</label>
          <select id="f-status" name="status" defaultValue={status} className="input min-w-36">
            <option value="">All statuses</option>
            {Object.entries(ORDER_STATUS).map(([v, s]) => (
              <option key={v} value={v}>{s.label}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn">Apply</button>
        {(channel || status) && <Link href={adminHref(base, "/sales")} className="btn btn-ghost">Clear</Link>}
      </form>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Orders could not be loaded: {error.message}
        </p>
      ) : rows.length === 0 ? (
        <Empty
          title={channel || status ? "No orders match" : "No orders yet"}
          body="Website orders appear here when a customer pays. Enter WhatsApp, B2B, sampling and replacement orders yourself."
          steps={["Add the customer under Sales, Customers.", "Select New order and add a line for each flavour.", "Confirm the order, then issue the invoice and dispatch it."]}
          action={{ href: newHref, label: "New order" }}
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line bg-raised text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Order</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Customer</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Channel</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Payment</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Cans</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="relative border-b border-line last:border-0 hover:bg-raised">
                  <td className="px-4 py-2.5">
                    <Link href={adminHref(base, `/sales/orders/${o.id}`)} className="font-mono text-[13px] font-medium after:absolute after:inset-0 after:content-['']">
                      {o.number}
                    </Link>
                    <p className="text-xs text-muted">{fmtDate(o.created_at)}</p>
                  </td>
                  <td className="max-w-56 truncate px-4 py-2.5">
                    {o.bill_to?.name ?? "–"}
                    {o.bill_to?.city && <span className="text-muted"> · {o.bill_to.city}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-[13px]">{CHANNELS[o.channel] ?? o.channel}</td>
                  <td className="px-4 py-2.5"><span className={ORDER_STATUS[o.status]?.badge}>{ORDER_STATUS[o.status]?.label}</span></td>
                  <td className="px-4 py-2.5"><span className={PAYMENT_STATUS[o.payment_status]?.badge}>{PAYMENT_STATUS[o.payment_status]?.label}</span></td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{o.order_items.reduce((n, i) => n + i.cans, 0).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{inrExact(Number(o.total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
