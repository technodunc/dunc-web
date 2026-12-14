import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getThresholds } from "./settings";
import { classify, daysBetween, todayIST } from "./stock";

// Everything the Dashboard shows, worked out in one place.
//
// A period is the last N days in India time, today included. Each money
// figure is compared with the N days before that.

export const RANGES = [7, 30, 90, 365] as const;
/** Channels that bring in money. Sampling and replacements go out at no charge. */
export const PAID_CHANNELS = ["website", "whatsapp", "b2b"];

export type Filters = { days: number; warehouse?: string; channel?: string; item?: string };
export type Kpi = { now: number; before: number };
export type Activity = { key: string; at: string; title: string; detail: string; href: string };

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const istDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "short", year: "2-digit" });
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);
const n = (v: unknown) => Number(v) || 0;

export async function loadDashboard(supabase: SupabaseClient, f: Filters) {
  const today = todayIST();
  const start = addDays(today, -(f.days - 1));
  const before = addDays(start, -f.days);
  const beforeIso = `${before}T00:00:00+05:30`;
  const count = { count: "exact" as const, head: true };

  const [
    thresholds, items, warehouses, orders, lots, sleeveOrders, expenses, stock, costs, reserved,
    toConfirm, toDispatch, unpaid, openLots, openSleeves, reviews, alerts,
    lastOrders, lastLots, lastPayments, lastExpenses,
  ] = await Promise.all([
    getThresholds(),
    supabase.from("items").select("id, name, status, reorder_at, color_bg").order("sort_order").order("name"),
    supabase.from("warehouses").select("id, name").order("name"),
    supabase
      .from("orders")
      .select("id, channel, warehouse_id, total, subtotal, confirmed_at, order_items(product_id, cans, taxable, total)")
      .in("status", ["confirmed", "dispatched", "delivered"])
      .gte("confirmed_at", beforeIso)
      .limit(5000),
    supabase
      .from("lots")
      .select("id, status, warehouse_id, ordered_at, lot_items(product_id, cans_ordered, cans_received, unit_cost)")
      .eq("kind", "purchase")
      .neq("status", "cancelled")
      .gte("ordered_at", before)
      .limit(2000),
    supabase.from("sleeve_orders").select("qty, qty_received, unit_cost, status, ordered_at").neq("status", "cancelled").gte("ordered_at", before).limit(2000),
    supabase.from("expenses").select("amount, paid_at").eq("direction", "outgoing").gte("paid_at", beforeIso).limit(5000),
    supabase
      .from("lot_items")
      .select("product_id, batch_id, cans_left, expiry_date, sampling_only, lot:lots!inner(status, received_at, warehouse_id)")
      .gt("cans_left", 0)
      .eq("lot.status", "received")
      .limit(2000),
    supabase.from("lot_items").select("product_id, cans_received, unit_cost").gt("unit_cost", 0).gt("cans_received", 0).limit(5000),
    supabase.from("orders").select("warehouse_id, order_items(product_id, cans)").eq("status", "confirmed").limit(1000),
    supabase.from("orders").select("id", count).eq("status", "pending"),
    supabase.from("orders").select("id", count).eq("status", "confirmed"),
    supabase.from("orders").select("id", count).in("status", ["confirmed", "dispatched", "delivered"]).in("payment_status", ["unpaid", "partial"]),
    supabase.from("lots").select("id", count).eq("kind", "purchase").in("status", ["ordered", "in_transit"]),
    supabase.from("sleeve_orders").select("id", count).in("status", ["open", "in_progress"]),
    supabase.from("reviews").select("id", count).eq("status", "pending"),
    supabase.from("notifications").select("id", count).is("read_at", null),
    supabase.from("orders").select("id, number, channel, total, bill_to, created_at").order("created_at", { ascending: false }).limit(6),
    supabase.from("lots").select("id, code, status, received_at, created_at").eq("kind", "purchase").order("created_at", { ascending: false }).limit(6),
    supabase.from("payments").select("id, amount, method, received_at, order:orders(id, number)").order("received_at", { ascending: false }).limit(6),
    supabase.from("expenses").select("id, name, amount, direction, paid_at").order("paid_at", { ascending: false }).limit(6),
  ]);

  const inNow = (day: string) => day >= start && day <= today;
  const inBefore = (day: string) => day >= before && day < start;
  const kpi = (): Kpi => ({ now: 0, before: 0 });
  const add = (k: Kpi, day: string, value: number) => {
    if (inNow(day)) k.now += value;
    else if (inBefore(day)) k.before += value;
  };

  // The purchase price of one can of each item: the average over every
  // purchase order that recorded a price.
  const costOf = new Map<string, number>();
  {
    const sum = new Map<string, { cans: number; value: number }>();
    for (const c of costs.data ?? []) {
      const s = sum.get(c.product_id) ?? { cans: 0, value: 0 };
      s.cans += c.cans_received;
      s.value += c.cans_received * n(c.unit_cost);
      sum.set(c.product_id, s);
    }
    sum.forEach((s, id) => costOf.set(id, s.value / s.cans));
  }

  // ---- Sales, orders, gross profit
  const channels = f.channel ? [f.channel] : PAID_CHANNELS;
  const sales = kpi(), orderCount = kpi(), profit = kpi();
  let costKnown = true;
  const perDay = new Map<string, number>();
  type Line = { product_id: string; cans: number; taxable: number; total: number };
  for (const o of orders.data ?? []) {
    if (!o.confirmed_at || !channels.includes(o.channel)) continue;
    if (f.warehouse && o.warehouse_id !== f.warehouse) continue;
    const lines = ((o.order_items ?? []) as Line[]).filter((l) => !f.item || l.product_id === f.item);
    if (f.item && lines.length === 0) continue;
    const day = istDay(o.confirmed_at);
    // With an item chosen, only that item's lines count (delivery is left out).
    const value = f.item ? lines.reduce((s, l) => s + n(l.total), 0) : n(o.total);
    const taxable = lines.reduce((s, l) => s + n(l.taxable), 0);
    const cost = lines.reduce((s, l) => {
      const c = costOf.get(l.product_id);
      if (c === undefined && inNow(day)) costKnown = false;
      return s + l.cans * (c ?? 0);
    }, 0);
    add(sales, day, value);
    add(orderCount, day, 1);
    add(profit, day, taxable - cost);
    if (inNow(day)) perDay.set(day, (perDay.get(day) ?? 0) + value);
  }

  // One point per day, or per month for a year.
  const series: { label: string; sales: number }[] = [];
  if (f.days <= 90) {
    for (let d = start; d <= today; d = addDays(d, 1)) series.push({ label: dayLabel(d), sales: Math.round(perDay.get(d) ?? 0) });
  } else {
    const months = new Map<string, number>();
    for (let d = start; d <= today; d = addDays(d, 1)) months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + (perDay.get(d) ?? 0));
    months.forEach((v, ym) => series.push({ label: monthLabel(ym), sales: Math.round(v) }));
  }

  // ---- Purchases: the value of the purchase orders raised in the period
  const purchases = kpi();
  type LotLine = { product_id: string; cans_ordered: number; cans_received: number; unit_cost: number };
  for (const l of lots.data ?? []) {
    if (f.warehouse && l.warehouse_id !== f.warehouse) continue;
    const value = ((l.lot_items ?? []) as LotLine[])
      .filter((i) => !f.item || i.product_id === f.item)
      .reduce((s, i) => s + (l.status === "received" ? i.cans_received : i.cans_ordered) * n(i.unit_cost), 0);
    add(purchases, l.ordered_at, value);
  }
  // Sleeves belong to no warehouse and no single item.
  if (!f.warehouse && !f.item) {
    for (const o of sleeveOrders.data ?? []) add(purchases, o.ordered_at, (o.status === "completed" ? (o.qty_received ?? o.qty) : o.qty) * n(o.unit_cost));
  }

  const spent = kpi();
  for (const e of expenses.data ?? []) add(spent, istDay(e.paid_at), n(e.amount));

  // ---- Stock held now
  type StockLine = { product_id: string; batch_id: string | null; cans_left: number; expiry_date: string | null; sampling_only: boolean; lot: unknown };
  const held = ((stock.data ?? []) as StockLine[])
    .map((s) => {
      const lot = one(s.lot as { received_at: string | null; warehouse_id: string } | null);
      return { ...s, warehouse_id: lot?.warehouse_id ?? "", cls: classify({ ...s, received_at: lot?.received_at ?? null }, thresholds, today) };
    })
    .filter((s) => (!f.warehouse || s.warehouse_id === f.warehouse) && (!f.item || s.product_id === f.item));
  const cansOf = (rows: typeof held) => rows.reduce((s, r) => s + r.cans_left, 0);
  const sellableOf = (id: string) => cansOf(held.filter((s) => s.product_id === id && (s.cls === "fresh" || s.cls === "ageing")));
  const watched = (items.data ?? []).filter((i) => i.status === "published" && (!f.item || i.id === f.item));
  const levels = watched.map((i) => ({ ...i, sellable: sellableOf(i.id), level: i.reorder_at > 0 ? i.reorder_at : thresholds.low_cans }));
  const live = held.filter((s) => s.cls !== "expired");
  const within = (days: number) => live.filter((s) => s.expiry_date && daysBetween(today, s.expiry_date) <= days);
  const batches = (rows: typeof held) => new Set(rows.map((r) => r.batch_id ?? r.product_id)).size;
  const reservedCans = (reserved.data ?? [])
    .filter((o) => !f.warehouse || o.warehouse_id === f.warehouse)
    .flatMap((o) => (o.order_items ?? []) as { product_id: string; cans: number }[])
    .filter((l) => !f.item || l.product_id === f.item)
    .reduce((s, l) => s + l.cans, 0);

  const inventory = {
    total: cansOf(held),
    sellable: cansOf(held.filter((s) => s.cls === "fresh" || s.cls === "ageing")),
    low: levels.filter((i) => i.sellable > 0 && i.sellable <= i.level),
    out: levels.filter((i) => i.sellable === 0),
    byWarehouse: (warehouses.data ?? [])
      .filter((w) => !f.warehouse || w.id === f.warehouse)
      .map((w) => ({ name: w.name, cans: cansOf(held.filter((s) => s.warehouse_id === w.id)) })),
  };
  const expiry = {
    in60: { cans: cansOf(within(60)), batches: batches(within(60)) },
    in30: { cans: cansOf(within(30)), batches: batches(within(30)) },
    expired: { cans: cansOf(held.filter((s) => s.cls === "expired")), batches: batches(held.filter((s) => s.cls === "expired")) },
    reserved: reservedCans,
  };

  // ---- Latest events, newest first
  const activity: Activity[] = [
    ...(lastOrders.data ?? []).map((o) => ({
      key: `o${o.id}`,
      at: o.created_at as string,
      title: `Order ${o.number} placed`,
      detail: `${(o.bill_to as { name?: string } | null)?.name ?? "Customer"} · ₹${Math.round(n(o.total)).toLocaleString("en-IN")}`,
      href: `/sales/orders/${o.id}`,
    })),
    ...(lastLots.data ?? []).map((l) => ({
      key: `l${l.id}`,
      at: (l.status === "received" && l.received_at ? `${l.received_at}T12:00:00+05:30` : l.created_at) as string,
      title: l.status === "received" ? `Purchase order ${l.code} completed` : `Purchase order ${l.code} raised`,
      detail: l.status === "received" ? "Cans added to stock" : "Cans on order",
      href: `/purchases/orders/${l.id}`,
    })),
    ...(lastPayments.data ?? []).map((p) => {
      const order = one(p.order as { id: string; number: string } | { id: string; number: string }[] | null);
      return {
        key: `p${p.id}`,
        at: p.received_at as string,
        title: `Payment of ₹${Math.round(n(p.amount)).toLocaleString("en-IN")} received`,
        detail: order ? `For order ${order.number}` : "Payment",
        href: order ? `/sales/orders/${order.id}` : "/sales",
      };
    }),
    ...(lastExpenses.data ?? []).map((e) => ({
      key: `e${e.id}`,
      at: e.paid_at as string,
      title: `${e.direction === "incoming" ? "Money in" : "Expense"}: ${e.name}`,
      detail: `₹${Math.round(n(e.amount)).toLocaleString("en-IN")}`,
      href: `/expenses/${e.id}`,
    })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 8);

  return {
    start,
    today,
    items: items.data ?? [],
    warehouses: warehouses.data ?? [],
    error: orders.error ?? lots.error ?? stock.error ?? items.error,
    kpis: { sales, purchases, spent, profit, orders: orderCount, costKnown },
    series,
    inventory,
    expiry,
    tasks: {
      toConfirm: toConfirm.count ?? 0,
      toDispatch: toDispatch.count ?? 0,
      unpaid: unpaid.count ?? 0,
      openPurchases: (openLots.count ?? 0) + (openSleeves.count ?? 0),
      reviews: reviews.count ?? 0,
      alerts: alerts.count ?? 0,
    },
    activity,
  };
}
