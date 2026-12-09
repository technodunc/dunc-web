import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { CHANNELS, ORDER_STATUS } from "@/lib/admin/sales";
import { fmtDay } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Batch trace" };

type Line = { id: string; mfg_date: string | null; expiry_date: string | null; cans_received: number; cans_left: number; product: { name: string } | null; lot: { id: string; code: string; kind: string; status: string } | null };
type Move = {
  cans: number;
  lot_item_id: string;
  order_item: { order: { id: string; number: string; channel: string; status: string; delivered_at: string | null; dispatched_at: string | null; bill_to: { name?: string; phone?: string; city?: string } | null } | null } | null;
};

/** Where every can of one batch came in and who received it: the recall list. */
export default async function BatchTrace({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const base = await adminBase();
  const supabase = await createClient();
  const { data: batch } = await supabase.from("batches").select("id, code, description").eq("id", id).maybeSingle();
  if (!batch) notFound();
  const { data: lineRows } = await supabase
    .from("lot_items")
    .select("id, mfg_date, expiry_date, cans_received, cans_left, product:products(name), lot:lots(id, code, kind, status)")
    .eq("batch_id", id)
    .order("mfg_date");
  const lines = (lineRows ?? []) as unknown as Line[];
  const { data: moveRows } = lines.length
    ? await supabase
        .from("stock_movements")
        .select("cans, lot_item_id, order_item:order_items(order:orders(id, number, channel, status, delivered_at, dispatched_at, bill_to))")
        .in("lot_item_id", lines.map((l) => l.id))
        .not("order_item_id", "is", null)
        .limit(20000)
    : { data: [] };

  // Net cans per order and flavour (a cancelled order nets to zero and is dropped).
  const byOrder = new Map<string, { order: NonNullable<NonNullable<Move["order_item"]>["order"]>; product: string; mfg: string | null; cans: number }>();
  for (const m of (moveRows ?? []) as unknown as Move[]) {
    const order = m.order_item?.order;
    const line = lines.find((l) => l.id === m.lot_item_id);
    if (!order || !line) continue;
    const key = `${order.id}|${line.id}`;
    const row = byOrder.get(key) ?? { order, product: line.product?.name ?? "–", mfg: line.mfg_date, cans: 0 };
    row.cans -= m.cans;
    byOrder.set(key, row);
  }
  const sent = [...byOrder.values()].filter((r) => r.cans > 0).sort((a, b) => a.order.number.localeCompare(b.order.number));
  const received = lines.reduce((n, l) => n + l.cans_received, 0);
  const left = lines.reduce((n, l) => n + l.cans_left, 0);

  return (
    <div className="max-w-4xl">
      <Link href={adminHref(base, "/batches")} className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        Batches
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">
        Batch <span className="font-mono">{batch.code}</span>
      </h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        {batch.description || "No description."} {received.toLocaleString("en-IN")} cans received · {left.toLocaleString("en-IN")} still in the warehouse ·{" "}
        {sent.reduce((n, r) => n + r.cans, 0).toLocaleString("en-IN")} sent out.
      </p>

      <section className="card overflow-x-auto">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">Came in on</h2>
        {lines.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">No lot has used this batch yet.</p>
        ) : (
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line bg-raised text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Lot</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Flavour</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Made</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Best before</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Received</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Left</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2.5">
                    {l.lot && (
                      <Link href={adminHref(base, `/inventory/lots/${l.lot.id}`)} className="font-mono text-[13px] underline">
                        {l.lot.code}
                      </Link>
                    )}
                    {l.lot?.kind === "return" && <span className="badge ml-2">Return</span>}
                  </td>
                  <td className="px-4 py-2.5">{l.product?.name}</td>
                  <td className="px-4 py-2.5 text-[13px]">{fmtDay(l.mfg_date)}</td>
                  <td className="px-4 py-2.5 text-[13px]">{fmtDay(l.expiry_date)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{l.cans_received}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{l.cans_left}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card mt-6 overflow-x-auto">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
          Who received it <span className="font-normal text-muted">· {sent.length}</span>
        </h2>
        {sent.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">No confirmed order has taken cans from this batch.</p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-raised text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Order</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Customer</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Channel</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Flavour</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Cans</th>
              </tr>
            </thead>
            <tbody>
              {sent.map((r) => (
                <tr key={`${r.order.id}${r.product}${r.mfg}`} className="border-b border-line last:border-0">
                  <td className="px-4 py-2.5">
                    <Link href={adminHref(base, `/sales/orders/${r.order.id}`)} className="font-mono text-[13px] underline">
                      {r.order.number}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    {r.order.bill_to?.name ?? "–"}
                    <span className="block text-xs text-muted">{[r.order.bill_to?.city, r.order.bill_to?.phone].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className="px-4 py-2.5 text-[13px]">{CHANNELS[r.order.channel] ?? r.order.channel}</td>
                  <td className="px-4 py-2.5 text-[13px]">{r.product}</td>
                  <td className="px-4 py-2.5"><span className={ORDER_STATUS[r.order.status]?.badge}>{ORDER_STATUS[r.order.status]?.label}</span></td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{r.cans}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
