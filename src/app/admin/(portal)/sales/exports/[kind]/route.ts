import { requireAccess } from "@/lib/admin/auth";
import { csvDate, dayRange, toCsv } from "@/lib/admin/csv";
import { CHANNELS, type InvoiceSnapshot, PAYMENT_METHODS, round2 } from "@/lib/admin/sales";
import { MOVE_LABEL } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

// CSV downloads for a date range (India time). Admins only; never cached.
export const dynamic = "force-dynamic";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Table = { headers: string[]; rows: (string | number | null)[][] };
type Range = { start: string; end: string };
const LIMIT = 50_000;

const BUILDERS: Record<string, (db: Supabase, r: Range) => Promise<Table>> = {
  /** One row per invoice line: the sales register, with HSN and the tax split. */
  "sales-register": async (db, r) => {
    const { data, error } = await db
      .from("invoices")
      .select("number, status, issued_at, place_of_supply, snapshot")
      .eq("kind", "tax_invoice")
      .gte("issued_at", r.start)
      .lte("issued_at", r.end)
      .order("issued_at")
      .limit(LIMIT);
    if (error) throw error;
    const rows = (data ?? []).flatMap((inv) => {
      const s = inv.snapshot as InvoiceSnapshot;
      const head = [inv.number, csvDate(inv.issued_at), inv.status === "cancelled" ? "Cancelled" : "Issued", s.order_number, CHANNELS[s.channel] ?? s.channel, s.bill_to?.name ?? "", s.bill_to?.gstin ?? "", inv.place_of_supply];
      const lines = s.lines.map((l) => [...head, l.description, l.sku, l.hsn, l.batch, l.expiry ?? "", l.cans, l.rate, l.gst_percent, l.taxable, l.cgst, l.sgst, l.igst, l.total]);
      return s.delivery > 0 ? [...lines, [...head, "Delivery charge", "", "", "", "", "", "", "", 0, 0, 0, 0, s.delivery]] : lines;
    });
    return { headers: ["Invoice no", "Invoice date", "Status", "Order", "Channel", "Party", "Party GSTIN", "Place of supply", "Item", "Product ID", "HSN", "Batch", "Best before", "Cans", "Rate", "GST %", "Taxable", "CGST", "SGST", "IGST", "Line total"], rows };
  },

  /** B2B parties: each invoice as a debit and each payment as a credit. */
  "b2b-ledger": async (db, r) => {
    const [inv, pay] = await Promise.all([
      db.from("invoices").select("number, issued_at, total, snapshot->bill_to->>name, snapshot->bill_to->>gstin, order:orders!inner(number, channel)").eq("kind", "tax_invoice").eq("status", "issued").eq("order.channel", "b2b").gte("issued_at", r.start).lte("issued_at", r.end).limit(LIMIT),
      db.from("payments").select("amount, method, reference, received_at, order:orders!inner(number, channel, bill_to)").eq("order.channel", "b2b").gte("received_at", r.start).lte("received_at", r.end).limit(LIMIT),
    ]);
    if (inv.error) throw inv.error;
    if (pay.error) throw pay.error;
    const entries = [
      ...((inv.data ?? []) as unknown as { number: string; issued_at: string; total: number; name: string | null; gstin: string | null; order: { number: string } }[]).map((i) => ({ at: i.issued_at, party: i.name ?? "", gstin: i.gstin ?? "", type: "Invoice", ref: i.number, order: i.order.number, debit: Number(i.total), credit: 0, note: "" })),
      ...((pay.data ?? []) as unknown as { amount: number; method: string; reference: string | null; received_at: string; order: { number: string; bill_to: { name?: string; gstin?: string } } }[]).map((p) => ({ at: p.received_at, party: p.order.bill_to?.name ?? "", gstin: p.order.bill_to?.gstin ?? "", type: "Receipt", ref: p.reference ?? "", order: p.order.number, debit: 0, credit: Number(p.amount), note: PAYMENT_METHODS[p.method] ?? p.method })),
    ].sort((a, b) => a.party.localeCompare(b.party) || a.at.localeCompare(b.at));
    return { headers: ["Party", "Party GSTIN", "Date", "Type", "Reference", "Order", "Debit", "Credit", "Note"], rows: entries.map((e) => [e.party, e.gstin, csvDate(e.at), e.type, e.ref, e.order, e.debit, e.credit, e.note]) };
  },

  /** Website and WhatsApp sales added up per day and GST rate. */
  "d2c-summary": async (db, r) => {
    const { data, error } = await db
      .from("orders")
      .select("channel, confirmed_at, delivery, ship_to->>state, order_items(cans, gst_percent, taxable, tax, total)")
      .in("channel", ["website", "whatsapp"])
      .in("status", ["confirmed", "dispatched", "delivered"])
      .gte("confirmed_at", r.start)
      .lte("confirmed_at", r.end)
      .limit(LIMIT);
    if (error) throw error;
    const groups = new Map<string, { day: string; channel: string; state: string; gst: number; orders: number; cans: number; taxable: number; tax: number; delivery: number; total: number }>();
    for (const o of (data ?? []) as unknown as { channel: string; confirmed_at: string; delivery: number; state: string | null; order_items: { cans: number; gst_percent: number; taxable: number; tax: number; total: number }[] }[]) {
      const day = csvDate(o.confirmed_at);
      o.order_items.forEach((i, index) => {
        const key = `${o.confirmed_at.slice(0, 10)}|${day}|${o.channel}|${o.state}|${i.gst_percent}`;
        const g = groups.get(key) ?? { day, channel: CHANNELS[o.channel] ?? o.channel, state: o.state ?? "", gst: Number(i.gst_percent), orders: 0, cans: 0, taxable: 0, tax: 0, delivery: 0, total: 0 };
        // The order and its delivery charge are counted once, on its first line.
        if (index === 0) {
          g.orders += 1;
          g.delivery += Number(o.delivery);
          g.total += Number(o.delivery);
        }
        g.cans += i.cans;
        g.taxable += Number(i.taxable);
        g.tax += Number(i.tax);
        g.total += Number(i.total);
        groups.set(key, g);
      });
    }
    const rows = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, g]) => [g.day, g.channel, g.state, g.gst, g.orders, g.cans, round2(g.taxable), round2(g.tax), round2(g.delivery), round2(g.total)]);
    return { headers: ["Date", "Channel", "Place of supply", "GST %", "Orders", "Cans", "Taxable", "GST", "Delivery", "Total"], rows };
  },

  /** Every payment received, with the Razorpay fee and what reached the bank. */
  payments: async (db, r) => {
    const { data, error } = await db
      .from("payments")
      .select("amount, method, razorpay_payment_id, fee, fee_tax, reference, received_at, order:orders(number, channel, razorpay_order_id, bill_to->>name)")
      .gte("received_at", r.start)
      .lte("received_at", r.end)
      .order("received_at")
      .limit(LIMIT);
    if (error) throw error;
    const rows = ((data ?? []) as unknown as { amount: number; method: string; razorpay_payment_id: string | null; fee: number; fee_tax: number; reference: string | null; received_at: string; order: { number: string; channel: string; razorpay_order_id: string | null; name: string | null } | null }[]).map((p) => [
      csvDate(p.received_at), p.order?.number ?? "", CHANNELS[p.order?.channel ?? ""] ?? "", p.order?.name ?? "", PAYMENT_METHODS[p.method] ?? p.method, Number(p.amount), Number(p.fee), Number(p.fee_tax), round2(Number(p.amount) - Number(p.fee) - Number(p.fee_tax)), p.razorpay_payment_id ?? "", p.order?.razorpay_order_id ?? "", p.reference ?? "",
    ]);
    return { headers: ["Date", "Order", "Channel", "Party", "Method", "Amount", "Gateway fee", "GST on fee", "Net received", "Razorpay payment ID", "Razorpay order ID", "Reference"], rows };
  },

  /** The stock ledger: every change to a can count. */
  "stock-movements": async (db, r) => {
    const { data, error } = await db
      .from("stock_movements")
      .select("kind, cans, note, created_at, lot_item:lot_items(mfg_date, expiry_date, product:items(name, sku), batch:batches(code), lot:lots(code)), order_item:order_items(order:orders(number))")
      .gte("created_at", r.start)
      .lte("created_at", r.end)
      .order("created_at")
      .limit(LIMIT);
    if (error) throw error;
    const rows = ((data ?? []) as unknown as { kind: string; cans: number; note: string | null; created_at: string; lot_item: { mfg_date: string | null; expiry_date: string | null; product: { name: string; sku: string } | null; batch: { code: string } | null; lot: { code: string } | null } | null; order_item: { order: { number: string } | null } | null }[]).map((m) => [
      csvDate(m.created_at), MOVE_LABEL[m.kind] ?? m.kind, m.lot_item?.product?.name ?? "", m.lot_item?.product?.sku ?? "", m.lot_item?.lot?.code ?? "", m.lot_item?.batch?.code ?? "", m.lot_item?.mfg_date ?? "", m.lot_item?.expiry_date ?? "", m.cans > 0 ? m.cans : 0, m.cans < 0 ? -m.cans : 0, m.order_item?.order?.number ?? "", m.note ?? "",
    ]);
    return { headers: ["Date", "Movement", "Flavour", "Product ID", "Lot", "Batch", "Manufactured", "Best before", "Cans in", "Cans out", "Order", "Note"], rows };
  },

  expenses: async (db, r) => {
    const { data, error } = await db
      .from("expenses")
      .select("name, direction, amount, party, paid_at, notes, category:expense_categories(name)")
      .gte("paid_at", r.start)
      .lte("paid_at", r.end)
      .order("paid_at")
      .limit(LIMIT);
    if (error) throw error;
    const rows = ((data ?? []) as unknown as { name: string; direction: string; amount: number; party: string | null; paid_at: string; notes: string | null; category: { name: string } | null }[]).map((e) => [
      csvDate(e.paid_at), e.name, e.category?.name ?? "", e.party ?? "", e.direction === "incoming" ? 0 : Number(e.amount), e.direction === "incoming" ? Number(e.amount) : 0, e.notes ?? "",
    ]);
    return { headers: ["Date", "Description", "Category", "Party", "Paid out", "Received", "Notes"], rows };
  },
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  await requireAccess("sales");
  const { kind } = await params;
  const build = Object.hasOwn(BUILDERS, kind) ? BUILDERS[kind] : null;
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!build) return new Response("Not found", { status: 404 });
  if (!DAY.test(from) || !DAY.test(to) || from > to) return new Response("Choose a valid date range.", { status: 400 });
  try {
    const table = await build(await createClient(), dayRange(from, to));
    return new Response(toCsv(table.headers, table.rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="dunc-${kind}_${from}_to_${to}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(`export ${kind} failed:`, error instanceof Error ? error.message : (error as { message?: string })?.message);
    return new Response("The export could not be made. Try again.", { status: 500 });
  }
}
