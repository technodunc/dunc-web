import { ArrowLeft, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelInvoice, cancelOrder, confirmOrder, issueInvoice, moveOrder, recordPayment } from "@/app/admin/sales-actions";
import { ActionButton, ActionForm } from "@/components/admin/MasterForm";
import { fmtDateTime, inrExact } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { type Address, CHANNELS, FREE_CHANNELS, ORDER_STATUS, PAYMENT_METHODS, PAYMENT_STATUS, addressLines, round2 } from "@/lib/admin/sales";
import { fmtDay, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Order" };

type Item = { id: string; description: string; cans: number; unit_price: number; gst_percent: number; taxable: number; tax: number; total: number };
type Move = { order_item_id: string; cans: number; lot_item: { expiry_date: string | null; lot_id: string; batch: { code: string } | null } | null };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data: order }, { data: payments }, { data: invoices }] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, number, channel, status, payment_status, bill_to, ship_to, coupon_code, subtotal, discount, delivery, tax, total, tracking_note, notes, razorpay_order_id, created_at, confirmed_at, dispatched_at, delivered_at, cancelled_at, warehouse:warehouses(name), order_items(id, description, cans, unit_price, gst_percent, taxable, tax, total)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("payments").select("id, method, amount, reference, razorpay_payment_id, received_at").eq("order_id", id).order("received_at"),
    supabase.from("invoices").select("id, number, kind, status, issued_at, total").eq("order_id", id).order("issued_at", { ascending: false }),
  ]);
  if (!order) notFound();
  const items = order.order_items as unknown as Item[];
  const { data: moveRows } = await supabase
    .from("stock_movements")
    .select("order_item_id, cans, lot_item:lot_items(expiry_date, lot_id, batch:batches(code))")
    .in("order_item_id", items.map((i) => i.id));
  const moves = (moveRows ?? []) as unknown as Move[];
  const taken = (itemId: string) => {
    const by = new Map<string, { batch: string; expiry: string | null; cans: number }>();
    for (const m of moves.filter((x) => x.order_item_id === itemId)) {
      const key = `${m.lot_item?.batch?.code}|${m.lot_item?.expiry_date}`;
      const row = by.get(key) ?? { batch: m.lot_item?.batch?.code ?? "–", expiry: m.lot_item?.expiry_date ?? null, cans: 0 };
      row.cans -= m.cans;
      by.set(key, row);
    }
    return [...by.values()].filter((b) => b.cans > 0);
  };

  const bill = order.bill_to as Address;
  const ship = order.ship_to as Address;
  const warehouse = order.warehouse as unknown as { name: string } | null;
  const paid = round2((payments ?? []).reduce((n, p) => n + Number(p.amount), 0));
  const due = round2(Number(order.total) - paid);
  const free = FREE_CHANNELS.includes(order.channel);
  const live = order.status !== "cancelled";
  const liveInvoice = (invoices ?? []).find((i) => i.kind === "tax_invoice" && i.status === "issued");
  const st = ORDER_STATUS[order.status];
  const pay = PAYMENT_STATUS[order.payment_status];
  const steps = [
    ["Placed", order.created_at],
    ["Confirmed", order.confirmed_at],
    ["Dispatched", order.dispatched_at],
    ["Delivered", order.delivered_at],
    ["Cancelled", order.cancelled_at],
  ].filter(([, at]) => at) as [string, string][];

  return (
    <div className="max-w-4xl">
      <Link href={adminHref(base, "/sales")} className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        Orders
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold tracking-tight">{order.number}</h1>
        <span className="badge">{CHANNELS[order.channel] ?? order.channel}</span>
        <span className={st?.badge}>{st?.label}</span>
        <span className={pay?.badge}>{pay?.label}</span>
        <span className="flex-1" />
        {(order.status === "pending" || order.status === "confirmed") && (
          <ActionButton
            action={cancelOrder.bind(null, order.id)}
            done="Order cancelled."
            confirm={order.status === "confirmed" ? "Cancel this order? Its cans go back into stock." : "Cancel this order?"}
            className="btn btn-danger"
          >
            Cancel order
          </ActionButton>
        )}
      </div>

      {/* The one next step for this order */}
      {order.status === "pending" && (
        <section className="card mb-6 flex flex-wrap items-center gap-3 p-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-medium">Next: confirm the order</h2>
            <p className="mt-0.5 text-[13px] text-muted">Takes the cans out of stock, earliest best-before first. It fails with a clear message if stock is short.</p>
          </div>
          <ActionButton action={confirmOrder.bind(null, order.id)} done="Order confirmed. Stock taken." className="btn btn-primary">
            Confirm order
          </ActionButton>
        </section>
      )}
      {order.status === "confirmed" && (
        <section className="card mb-6 p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-medium">Next: dispatch</h2>
          <ActionForm
            action={moveOrder.bind(null, order.id, "dispatched")}
            fields={[{ name: "tracking_note", label: "Tracking note", span: 12, placeholder: "Courier and tracking number, or who is delivering" }]}
            submit="Mark dispatched"
            saved="Order dispatched."
          />
        </section>
      )}
      {order.status === "dispatched" && (
        <section className="card mb-6 p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-medium">Next: delivered?</h2>
          <ActionForm
            action={moveOrder.bind(null, order.id, "delivered")}
            fields={[{ name: "tracking_note", label: "Note (optional)", span: 12, defaultValue: order.tracking_note ?? "" }]}
            submit="Mark delivered"
            saved="Order delivered."
          />
        </section>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        {(
          [
            ["Bill to", bill],
            ["Ship to", ship],
          ] as const
        ).map(([title, a]) => (
          <section key={title} className="card p-4 sm:p-5">
            <h2 className="text-xs font-medium uppercase tracking-wide text-muted">{title}</h2>
            <p className="mt-2 text-sm font-medium">{a.name}</p>
            {addressLines(a).map((l) => (
              <p key={l} className="text-[13px] text-muted">{l}</p>
            ))}
            {a.gstin && <p className="mt-1 font-mono text-[13px]">GSTIN {a.gstin}</p>}
            {(a.phone || a.email) && <p className="mt-1 text-[13px] text-muted">{[a.phone, a.email].filter(Boolean).join(" · ")}</p>}
          </section>
        ))}
      </div>

      <section className="card mt-6 overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="border-b border-line bg-raised text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">Item</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Cans</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Rate</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Taxable</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">GST</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b border-line align-top">
                <td className="px-4 py-2.5">
                  <p className="font-medium">{i.description}</p>
                  {taken(i.id).map((b) => (
                    <p key={`${b.batch}${b.expiry}`} className="text-xs text-muted">
                      {b.cans} from batch <span className="font-mono">{b.batch}</span> · best before {fmtDay(b.expiry)}
                    </p>
                  ))}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{i.cans}</td>
                <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{inrExact(Number(i.unit_price))}</td>
                <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{inrExact(Number(i.taxable))}</td>
                <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">
                  {inrExact(Number(i.tax))} <span className="font-sans text-xs text-muted">{Number(i.gst_percent)}%</span>
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{inrExact(Number(i.total))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="text-[13px]">
            {Number(order.discount) > 0 && (
              <tr>
                <td colSpan={5} className="px-4 pt-2.5 text-right text-muted">Coupon {order.coupon_code} (already taken off)</td>
                <td className="px-4 pt-2.5 text-right font-mono tabular-nums">−{inrExact(Number(order.discount))}</td>
              </tr>
            )}
            <tr>
              <td colSpan={5} className="px-4 pt-2.5 text-right text-muted">Taxable value</td>
              <td className="px-4 pt-2.5 text-right font-mono tabular-nums">{inrExact(Number(order.subtotal))}</td>
            </tr>
            <tr>
              <td colSpan={5} className="px-4 pt-1 text-right text-muted">GST</td>
              <td className="px-4 pt-1 text-right font-mono tabular-nums">{inrExact(Number(order.tax))}</td>
            </tr>
            {Number(order.delivery) > 0 && (
              <tr>
                <td colSpan={5} className="px-4 pt-1 text-right text-muted">Delivery</td>
                <td className="px-4 pt-1 text-right font-mono tabular-nums">{inrExact(Number(order.delivery))}</td>
              </tr>
            )}
            <tr>
              <td colSpan={5} className="px-4 py-2.5 text-right font-medium">Total</td>
              <td className="px-4 py-2.5 text-right font-mono text-sm font-medium tabular-nums">{inrExact(Number(order.total))}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-4 sm:p-5">
          <h2 className="text-sm font-medium">Documents</h2>
          {(invoices ?? []).length === 0 ? (
            <p className="mt-2 text-[13px] text-muted">Nothing issued yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {(invoices ?? []).map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
                  <span className={`font-mono font-medium ${d.status === "cancelled" ? "line-through opacity-60" : ""}`}>{d.number}</span>
                  <span className="text-muted">{d.kind === "tax_invoice" ? "Tax invoice" : "Quotation"}</span>
                  {d.status === "cancelled" && <span className="badge badge-danger">Cancelled</span>}
                  <span className="flex-1" />
                  <a href={adminHref(base, `/sales/invoices/${d.id}/pdf`)} className="btn btn-sm" target="_blank" rel="noreferrer">
                    <Download size={14} aria-hidden />
                    PDF
                  </a>
                  {d.status === "issued" && (
                    <ActionButton
                      action={cancelInvoice.bind(null, d.id)}
                      done="Document cancelled."
                      confirm={`Cancel ${d.number}? The number is not reused.`}
                      className="btn btn-ghost btn-sm"
                    >
                      Cancel
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          )}
          {live && (
            <div className="mt-4 flex flex-wrap gap-2">
              {!liveInvoice && order.status !== "pending" && (
                <ActionButton action={issueInvoice.bind(null, order.id, "tax_invoice")} done="Tax invoice issued." className="btn btn-primary">
                  Issue tax invoice
                </ActionButton>
              )}
              {order.status === "pending" && !free && (
                <ActionButton action={issueInvoice.bind(null, order.id, "quotation")} done="Quotation issued." className="btn">
                  Issue quotation
                </ActionButton>
              )}
            </div>
          )}
          {order.status === "pending" && <p className="mt-3 text-xs text-muted">A tax invoice can be issued once the order is confirmed.</p>}
        </section>

        <section className="card p-4 sm:p-5">
          <h2 className="text-sm font-medium">
            Payments{" "}
            {!free && <span className="font-normal text-muted">· {due > 0 ? `${inrExact(due)} due` : "paid in full"}</span>}
          </h2>
          {(payments ?? []).length > 0 && (
            <ul className="mt-3 divide-y divide-line">
              {(payments ?? []).map((p) => (
                <li key={p.id} className="flex items-baseline gap-3 py-2 text-[13px]">
                  <span className="font-mono tabular-nums">{inrExact(Number(p.amount))}</span>
                  <span className="min-w-0 flex-1 truncate text-muted">
                    {PAYMENT_METHODS[p.method] ?? p.method}
                    {(p.reference || p.razorpay_payment_id) && <span className="font-mono"> · {p.reference ?? p.razorpay_payment_id}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted">{fmtDateTime(p.received_at)}</span>
                </li>
              ))}
            </ul>
          )}
          {free ? (
            <p className="mt-2 text-[13px] text-muted">This order leaves at no charge.</p>
          ) : live && due > 0 ? (
            <div className="mt-4">
              <ActionForm
                action={recordPayment.bind(null, order.id)}
                fields={[
                  { name: "amount", label: "Amount received (₹)", type: "number", span: 6, defaultValue: due },
                  {
                    name: "method",
                    label: "How",
                    type: "select",
                    span: 6,
                    options: [
                      { value: "bank", label: "Bank transfer" },
                      { value: "upi", label: "UPI" },
                      { value: "cash", label: "Cash" },
                    ],
                  },
                  { name: "received_on", label: "Received on", type: "date", span: 6, defaultValue: todayIST() },
                  { name: "reference", label: "Reference", span: 6, placeholder: "UTR or cheque number" },
                ]}
                submit="Record payment"
                saved="Payment recorded."
                primary={false}
                resetOnSave
              />
            </div>
          ) : null}
        </section>
      </div>

      <section className="card mt-6 p-4 sm:p-5">
        <h2 className="text-sm font-medium">History</h2>
        <ul className="mt-2 space-y-1 text-[13px]">
          {steps.map(([label, at]) => (
            <li key={label} className="flex gap-3">
              <span className="w-24 text-muted">{label}</span>
              <span>{fmtDateTime(at)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 text-[13px]">
          <div className="flex gap-3"><dt className="w-24 text-muted">Ships from</dt><dd>{warehouse?.name ?? "–"}</dd></div>
          {order.tracking_note && <div className="flex gap-3"><dt className="w-24 text-muted">Tracking</dt><dd>{order.tracking_note}</dd></div>}
          {order.notes && <div className="flex gap-3"><dt className="w-24 text-muted">Note</dt><dd>{order.notes}</dd></div>}
          {order.razorpay_order_id && <div className="flex gap-3"><dt className="w-24 text-muted">Razorpay</dt><dd className="font-mono">{order.razorpay_order_id}</dd></div>}
        </dl>
      </section>
    </div>
  );
}
