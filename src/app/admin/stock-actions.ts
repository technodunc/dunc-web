"use server";

import { refresh, revalidateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/admin/actions";
import { adminBase, adminHref, requireAdmin, requireEdit } from "@/lib/admin/auth";
import { emailPendingAlerts } from "@/lib/admin/alert-email";
import { CANS_PER_BOX, todayIST } from "@/lib/admin/stock";
import { TAGS } from "@/lib/catalog";
import { site } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

// Lots and stock. Can counts change only inside the database functions
// (receive_lot, adjust_stock), which lock the rows and write the ledger.

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const uuid = /^[0-9a-f-]{36}$/;
/** Messages the database wrote for the person; anything else is logged and hidden. */
const readable = (error: { code?: string; message: string }, fallback: string) =>
  error.code === "22023" || error.code === "P0002" || error.code === "42501"
    ? error.message.replace(/^[A-Z_]+:\s*/, "") // drop the machine prefix, e.g. "EXPIRED: "
    : fallback;
const stockChanged = () => {
  revalidateTag(TAGS.catalog, { expire: 0 });
  refresh();
};

export async function createLot(_prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("purchases");
  const head = z
    .object({
      warehouse_id: z.uuid("Choose a warehouse."),
      vendor_id: z.uuid().or(z.literal("")),
      ordered_at: day,
      expected_at: day.or(z.literal("")).optional(),
      note: z.string().trim().max(300, "Keep the note under 300 characters."),
    })
    .safeParse(Object.fromEntries(form));
  if (!head.success) {
    const fields: Record<string, string> = {};
    head.error.issues.forEach((i) => (fields[String(i.path[0])] ??= i.message));
    return { error: "Check the highlighted fields.", fields };
  }
  if (head.data.ordered_at > todayIST()) {
    return { error: "The order date cannot be in the future.", fields: { ordered_at: "This date is in the future." } };
  }
  // One "boxes_<product id>" field per flavour.
  const lines: { product_id: string; boxes_ordered: number; cans_ordered: number; unit_cost: number }[] = [];
  for (const [key, raw] of form.entries()) {
    if (!key.startsWith("boxes_") || raw === "") continue;
    const productId = key.slice(6);
    const boxes = Number(raw);
    if (!uuid.test(productId) || !Number.isInteger(boxes) || boxes < 0 || boxes > 100_000) {
      return { error: "Boxes must be whole numbers.", fields: { [key]: "Enter a whole number of boxes." } };
    }
    // "cost_<product id>": what DUNC pays per can, GST excluded. Empty = 0.
    const cost = Number(form.get(`cost_${productId}`) || 0);
    if (!Number.isFinite(cost) || cost < 0 || cost > 100_000) {
      return { error: "Check the price per can.", fields: { [`cost_${productId}`]: "Enter a price, e.g. 42.50." } };
    }
    if (boxes > 0) {
      lines.push({ product_id: productId, boxes_ordered: boxes, cans_ordered: boxes * CANS_PER_BOX, unit_cost: Math.round(cost * 100) / 100 });
    }
  }
  if (lines.length === 0) return { error: "Enter the number of boxes for at least one flavour." };

  const supabase = await createClient();
  const { data: lot, error } = await supabase
    .from("lots")
    .insert({
      warehouse_id: head.data.warehouse_id,
      vendor_id: head.data.vendor_id || null,
      ordered_at: head.data.ordered_at,
      expected_at: head.data.expected_at || null,
      note: head.data.note || null,
    })
    .select("id")
    .single();
  if (error || !lot) {
    console.error("createLot failed:", error?.message);
    return { error: "The purchase order could not be saved. Try again." };
  }
  const { error: lineError } = await supabase.from("lot_items").insert(lines.map((l) => ({ ...l, lot_id: lot.id })));
  if (lineError) {
    console.error("createLot lines failed:", lineError.message);
    await supabase.from("lots").delete().eq("id", lot.id);
    return { error: "The purchase order could not be saved. Try again." };
  }
  return { ok: true, href: adminHref(await adminBase(), `/purchases/orders/${lot.id}`) };
}

/** Ordered -> in transit (the manufacturer has canned and shipped it). */
export async function markInTransit(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("purchases");
  const mfg = String(form.get("mfg_date") ?? "");
  if (mfg && (!day.safeParse(mfg).success || mfg > todayIST())) {
    return { error: "Check the manufacturing date.", fields: { mfg_date: "Choose a date that is not in the future." } };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("lots")
    .update({ status: "in_transit", mfg_date: mfg || null })
    .eq("id", id)
    .eq("status", "ordered");
  if (error) {
    console.error("markInTransit failed:", error.message);
    return { error: "The purchase order could not be updated. Try again." };
  }
  if (mfg) await supabase.from("lot_items").update({ mfg_date: mfg }).eq("lot_id", id);
  refresh();
  return { ok: true };
}

export async function cancelLot(id: string): Promise<FormState> {
  await requireEdit("purchases");
  const supabase = await createClient();
  const { error } = await supabase.from("lots").update({ status: "cancelled" }).eq("id", id).in("status", ["ordered", "in_transit"]);
  if (error) {
    console.error("cancelLot failed:", error.message);
    return { error: "The purchase order could not be cancelled. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Fields: received_at, and per line batch_<id>, mfg_<id>, cans_<id>. */
export async function receiveLot(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("purchases");
  const received = String(form.get("received_at") ?? "");
  if (!day.safeParse(received).success) return { error: "Choose the date the lot arrived.", fields: { received_at: "Choose a date." } };

  const supabase = await createClient();
  const { data: lines } = await supabase.from("lot_items").select("id").eq("lot_id", id);
  const items: { lot_item_id: string; batch_id: string; mfg_date: string; cans_received: number }[] = [];
  const fields: Record<string, string> = {};
  for (const line of lines ?? []) {
    const batch = String(form.get(`batch_${line.id}`) ?? "");
    const mfg = String(form.get(`mfg_${line.id}`) ?? "");
    const count = Number(form.get(`cans_${line.id}`));
    if (!uuid.test(batch)) fields[`batch_${line.id}`] = "Choose the batch printed on the cans.";
    if (!day.safeParse(mfg).success) fields[`mfg_${line.id}`] = "Enter the manufacturing date printed on the cans.";
    if (!Number.isInteger(count) || count < 0) fields[`cans_${line.id}`] = "Enter the cans counted.";
    items.push({ lot_item_id: line.id, batch_id: batch, mfg_date: mfg, cans_received: count });
  }
  if (Object.keys(fields).length) return { error: "Every flavour needs a batch, a manufacturing date and a count.", fields };
  if (items.length === 0) return { error: "This lot has no lines." };

  const { error } = await supabase.rpc("receive_lot", { p_lot: id, p_received: received, p_items: items });
  if (error) {
    if (!["22023", "P0002", "42501"].includes(error.code ?? "")) console.error("receiveLot failed:", error.message);
    return { error: readable(error, "The lot could not be received. Try again.") };
  }
  stockChanged();
  return { ok: true };
}

export async function adjustStock(_prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("inventory");
  const parsed = z
    .object({
      lot_item_id: z.uuid(),
      kind: z.enum(["damage", "adjust"]),
      cans: z.coerce.number({ message: "Enter a number of cans." }).int("Enter a whole number.").refine((n) => n !== 0, "Enter a number of cans."),
      note: z.string().trim().min(3, "Say why the count is changing.").max(200),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    parsed.error.issues.forEach((i) => (fields[String(i.path[0])] ??= i.message));
    return { error: "Check the highlighted fields.", fields };
  }
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_lot_item: v.lot_item_id,
    // Damage always removes; a correction keeps the sign typed.
    p_cans: v.kind === "damage" ? -Math.abs(v.cans) : v.cans,
    p_kind: v.kind,
    p_note: v.note,
  });
  if (error) {
    if (!["22023", "P0002", "42501"].includes(error.code ?? "")) console.error("adjustStock failed:", error.message);
    return { error: readable(error, "The count could not be changed. Try again.") };
  }
  stockChanged();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
export async function markRead(id: string | null): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  const { error } = id ? await query.eq("id", id) : await query;
  if (error) {
    console.error("markRead failed:", error.message);
    return { error: "Could not update notifications. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Runs the daily checks now. Returns how many new alerts were written. */
export async function runChecks(): Promise<FormState & { count?: number }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("run_daily_checks");
  if (error) {
    console.error("runChecks failed:", error.message);
    return { error: "The checks could not run. Try again." };
  }
  // Email what is new, when the email service is connected.
  await emailPendingAlerts(supabase, site.url);
  refresh();
  return { ok: true, count: Number(data ?? 0) };
}

/**
 * Stock a B2B customer sends back. It comes in as a "return" lot that is
 * sampling only. Fields per flavour: cans_<id>, batch_<id>, mfg_<id>.
 */
export async function receiveReturn(_prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("inventory");
  const head = z
    .object({
      customer_id: z.uuid("Choose the customer."),
      warehouse_id: z.uuid("Choose a warehouse."),
      received_at: day,
      note: z.string().trim().max(300, "Keep the note under 300 characters."),
    })
    .safeParse(Object.fromEntries(form));
  if (!head.success) {
    const fields: Record<string, string> = {};
    head.error.issues.forEach((i) => (fields[String(i.path[0])] ??= i.message));
    return { error: "Check the highlighted fields.", fields };
  }
  const supabase = await createClient();
  const { data: products } = await supabase.from("items").select("id");
  const items: { product_id: string; batch_id: string; mfg_date: string; cans: number }[] = [];
  const fields: Record<string, string> = {};
  for (const p of products ?? []) {
    const raw = String(form.get(`cans_${p.id}`) ?? "").trim();
    if (!raw || raw === "0") continue;
    const count = Number(raw);
    const batch = String(form.get(`batch_${p.id}`) ?? "");
    const mfg = String(form.get(`mfg_${p.id}`) ?? "");
    if (!Number.isInteger(count) || count < 1) fields[`cans_${p.id}`] = "Enter a whole number of cans.";
    if (!uuid.test(batch)) fields[`batch_${p.id}`] = "Choose the batch printed on the cans.";
    if (!day.safeParse(mfg).success) fields[`mfg_${p.id}`] = "Enter the manufacturing date printed on the cans.";
    items.push({ product_id: p.id, batch_id: batch, mfg_date: mfg, cans: count });
  }
  if (Object.keys(fields).length) return { error: "Every returned flavour needs a batch, a manufacturing date and a count.", fields };
  if (items.length === 0) return { error: "Enter the cans that came back for at least one flavour." };

  const { data: lot, error } = await supabase.rpc("receive_return", {
    p_customer: head.data.customer_id,
    p_warehouse: head.data.warehouse_id,
    p_received: head.data.received_at,
    p_items: items,
    p_note: head.data.note || null,
  });
  if (error || !lot) {
    if (!["22023", "P0002", "42501"].includes(error?.code ?? "")) console.error("receiveReturn failed:", error?.message);
    return { error: error ? readable(error, "The return could not be saved. Try again.") : "The return could not be saved. Try again." };
  }
  revalidateTag(TAGS.catalog, { expire: 0 });
  return { ok: true, href: adminHref(await adminBase(), `/purchases/orders/${lot}`) };
}
