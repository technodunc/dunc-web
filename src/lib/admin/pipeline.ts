import "server-only";

import { getThresholds } from "@/lib/admin/settings";
import { type StockClass, type Thresholds, classify, daysBetween, fmtDay, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

// One read of every can's position, used by the Pipeline board and Overview.

export type Card = { id: string; href: string; title: string; sub: string; cans: number; color?: string; tone?: "warn" | "danger" };
export type Column = { key: string; title: string; hint: string; cans: number; cards: Card[]; tone?: "warn" | "danger" };
export type Pipeline = {
  columns: Column[];
  funnel: { label: string; cans: number }[];
  byProduct: Record<string, { sellable: number; sampling: number; expired: number }>;
  products: { id: string; name: string; status: string; color_bg: string }[];
  batches: { id: string; code: string }[];
  thresholds: Thresholds;
  error: string | null;
};

type Line = {
  id: string;
  product_id: string;
  batch_id: string | null;
  cans_ordered: number;
  cans_left: number;
  mfg_date: string | null;
  expiry_date: string | null;
  sampling_only: boolean;
  product: { name: string; color_bg: string } | null;
  batch: { code: string } | null;
};
type Lot = { id: string; code: string; kind: string; status: string; ordered_at: string; received_at: string | null; lot_items: Line[] };
type Order = {
  id: string;
  number: string;
  channel: string;
  status: string;
  bill_to: { name?: string } | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  order_items: { product_id: string; cans: number }[];
};

const CHANNEL: Record<string, string> = { website: "Website", whatsapp: "WhatsApp", b2b: "B2B", sampling: "Sampling", replacement: "Replacement" };

export async function loadPipeline(filter: { product?: string; batch?: string; days?: number } = {}): Promise<Pipeline> {
  const days = filter.days ?? 30;
  const today = todayIST();
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const supabase = await createClient();
  const [lotsR, ordersR, movesR, productsR, batchesR, t] = await Promise.all([
    supabase
      .from("lots")
      .select(
        "id, code, kind, status, ordered_at, received_at, lot_items(id, product_id, batch_id, cans_ordered, cans_left, mfg_date, expiry_date, sampling_only, product:products(name, color_bg), batch:batches(code))",
      )
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("orders")
      .select("id, number, channel, status, bill_to, dispatched_at, delivered_at, order_items(product_id, cans)")
      .or(`status.eq.dispatched,and(status.eq.delivered,delivered_at.gte.${since})`)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("stock_movements")
      .select("kind, cans, lot_item:lot_items(product_id, batch_id)")
      .gte("created_at", since)
      .limit(20000),
    supabase.from("products").select("id, name, status, color_bg").order("sort_order").order("name"),
    supabase.from("batches").select("id, code").order("created_at", { ascending: false }),
    getThresholds(),
  ]);
  const lots = (lotsR.data ?? []) as unknown as Lot[];
  const orders = (ordersR.data ?? []) as unknown as Order[];
  const moves = (movesR.data ?? []) as unknown as { kind: string; cans: number; lot_item: { product_id: string; batch_id: string | null } | null }[];

  const keep = (l: { product_id: string; batch_id: string | null }) =>
    (!filter.product || l.product_id === filter.product) && (!filter.batch || l.batch_id === filter.batch);

  const col = (key: string, title: string, hint: string, tone?: Column["tone"]): Column => ({ key, title, hint, cans: 0, cards: [], tone });
  const ordered = col("ordered", "Ordered", "Placed with the manufacturer");
  const transit = col("transit", "In transit", "Canned and on the way");
  const stock = col("stock", "In stock", "Sellable, first to ship at the top");
  const push = col("push", "Push to sampling", `Under ${t.min_sale_days} days left, ${t.stock_age_days}+ days here, or returned`, "warn");
  const shipped = col("shipped", "Shipped", "Dispatched, not yet delivered");
  const delivered = col("delivered", "Delivered", `In the last ${days} days`);
  const expired = col("expired", "Expired", "Past best-before. Write these off", "danger");
  const add = (c: Column, card: Card) => {
    c.cards.push(card);
    c.cans += card.cans;
  };

  const byProduct: Pipeline["byProduct"] = {};
  const shelf: { line: Line; lot: Lot; cls: StockClass }[] = [];
  for (const lot of lots) {
    for (const line of lot.lot_items) {
      if (lot.status === "received" && line.cans_left > 0) {
        const cls = classify({ ...line, received_at: lot.received_at }, t, today);
        // Stock totals per flavour ignore the filter: Overview needs all of them.
        const p = (byProduct[line.product_id] ??= { sellable: 0, sampling: 0, expired: 0 });
        if (cls === "expired") p.expired += line.cans_left;
        else if (cls === "sampling") p.sampling += line.cans_left;
        else p.sellable += line.cans_left;
        if (keep(line)) shelf.push({ line, lot, cls });
      } else if (lot.status !== "received" && lot.kind === "purchase" && keep(line)) {
        add(lot.status === "ordered" ? ordered : transit, {
          id: line.id,
          href: `/inventory/lots/${lot.id}`,
          title: line.product?.name ?? "Flavour",
          sub: `${lot.code} · ordered ${fmtDay(lot.ordered_at)}`,
          cans: line.cans_ordered,
          color: line.product?.color_bg,
        });
      }
    }
  }
  shelf.sort((a, b) => (a.line.expiry_date ?? "").localeCompare(b.line.expiry_date ?? ""));
  for (const { line, lot, cls } of shelf) {
    const left = line.expiry_date ? daysBetween(today, line.expiry_date) : 0;
    const here = lot.received_at ? daysBetween(lot.received_at, today) : 0;
    const why = line.sampling_only ? "returned stock" : cls === "ageing" ? `${here} days in the warehouse` : `${left} days left`;
    add(cls === "expired" ? expired : cls === "fresh" ? stock : push, {
      id: line.id,
      href: `/inventory/lots/${lot.id}`,
      title: line.product?.name ?? "Flavour",
      sub:
        cls === "fresh"
          ? `Batch ${line.batch?.code ?? "–"} · best before ${fmtDay(line.expiry_date)}`
          : cls === "expired"
            ? `Batch ${line.batch?.code ?? "–"} · expired ${fmtDay(line.expiry_date)}`
            : `Batch ${line.batch?.code ?? "–"} · ${why}`,
      cans: line.cans_left,
      color: line.product?.color_bg,
      tone: cls === "expired" ? "danger" : cls === "fresh" ? undefined : "warn",
    });
  }
  for (const o of orders) {
    const n = o.order_items.filter((i) => !filter.product || i.product_id === filter.product).reduce((s, i) => s + i.cans, 0);
    if (n === 0) continue;
    add(o.status === "dispatched" ? shipped : delivered, {
      id: o.id,
      href: `/sales/orders/${o.id}`,
      title: o.bill_to?.name || o.number,
      sub: `${o.number} · ${CHANNEL[o.channel] ?? o.channel} · ${fmtDay((o.status === "dispatched" ? o.dispatched_at : o.delivered_at)?.slice(0, 10) ?? null)}`,
      cans: n,
    });
  }

  const sum = (kind: string) => moves.filter((m) => m.kind === kind && m.lot_item && keep(m.lot_item)).reduce((n, m) => n + m.cans, 0);
  const sinceDay = since.slice(0, 10);
  const funnel = [
    {
      label: "Ordered",
      cans: lots
        .filter((l) => l.kind === "purchase" && l.ordered_at >= sinceDay)
        .flatMap((l) => l.lot_items.filter(keep))
        .reduce((n, i) => n + i.cans_ordered, 0),
    },
    { label: "Received", cans: sum("inward") },
    // Cancelled orders put their cans back, so they come off the sold figure.
    { label: "Sold", cans: Math.max(0, -sum("sale") - sum("cancelled")) },
    { label: "Sampled", cans: Math.max(0, -sum("sampling")) },
    { label: "Replaced", cans: Math.max(0, -sum("replacement")) },
    { label: "Returned", cans: sum("return_in") },
    { label: "Written off", cans: Math.max(0, -sum("damage")) },
  ];

  return {
    columns: [ordered, transit, stock, push, shipped, delivered, expired],
    funnel,
    byProduct,
    products: productsR.data ?? [],
    batches: batchesR.data ?? [],
    thresholds: t,
    error: lotsR.error?.message ?? ordersR.error?.message ?? movesR.error?.message ?? null,
  };
}
