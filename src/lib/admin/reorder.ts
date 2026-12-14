import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { CANS_PER_BOX, todayIST } from "./stock";

// "Raise a purchase order?" suggestions.
//
// An item or a sleeve is suggested when its stock is at or below its reorder
// level, nothing is already on order for it, and nobody denied the suggestion
// in the last few days. Nothing is stored: the list is worked out from stock
// each time, so it is always current.

export type Suggestion = {
  kind: "item" | "sleeve";
  id: string;
  name: string;
  /** Sellable cans, or sleeves in stock. */
  have: number;
  level: number;
  suggested: number;
};

export const DENY_DAYS = 7;

export async function reorderSuggestions(supabase: SupabaseClient): Promise<Suggestion[]> {
  const today = todayIST();
  const [items, avail, onOrder, sleeves, sleeveStock, sleeveOrders, hidden] = await Promise.all([
    supabase.from("items").select("id, name, reorder_at, reorder_qty").gt("reorder_at", 0),
    supabase.from("store_availability").select("product_id, cans"),
    supabase.from("lot_items").select("product_id, lot:lots!inner(status, kind)").in("lot.status", ["ordered", "in_transit"]),
    supabase.from("sleeves").select("id, code, description, low_at").gt("low_at", 0),
    supabase.from("sleeve_stock").select("sleeve_id, qty"),
    supabase.from("sleeve_orders").select("sleeve_id").in("status", ["open", "in_progress"]),
    supabase.from("reorder_dismissals").select("kind, ref_id").gte("hidden_until", today),
  ]);
  const denied = new Set((hidden.data ?? []).map((d) => `${d.kind}:${d.ref_id}`));
  const coming = new Set((onOrder.data ?? []).map((l) => l.product_id as string));
  const sleevesComing = new Set((sleeveOrders.data ?? []).map((o) => o.sleeve_id as string));
  const out: Suggestion[] = [];

  for (const it of items.data ?? []) {
    const have = avail.data?.find((a) => a.product_id === it.id)?.cans ?? 0;
    if (have > it.reorder_at || coming.has(it.id) || denied.has(`item:${it.id}`)) continue;
    // Whole boxes: the manufacturer ships boxes of one flavour.
    const want = it.reorder_qty > 0 ? it.reorder_qty : it.reorder_at * 2;
    out.push({ kind: "item", id: it.id, name: it.name, have, level: it.reorder_at, suggested: Math.ceil(want / CANS_PER_BOX) * CANS_PER_BOX });
  }
  for (const s of sleeves.data ?? []) {
    const have = sleeveStock.data?.find((q) => q.sleeve_id === s.id)?.qty ?? 0;
    if (have > s.low_at || sleevesComing.has(s.id) || denied.has(`sleeve:${s.id}`)) continue;
    out.push({ kind: "sleeve", id: s.id, name: s.description ? `${s.code} · ${s.description}` : s.code, have, level: s.low_at, suggested: s.low_at * 2 });
  }
  return out;
}
