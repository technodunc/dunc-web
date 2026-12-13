"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/admin/actions";
import { requireEdit } from "@/lib/admin/auth";
import { DENY_DAYS } from "@/lib/admin/reorder";
import { todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

// Sleeve purchase orders and reorder suggestions. Purchase orders for cans
// are lots: see stock-actions.ts.

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const fieldErrors = (error: z.ZodError) => {
  const fields: Record<string, string> = {};
  error.issues.forEach((i) => (fields[String(i.path[0])] ??= i.message));
  return fields;
};
/** Database messages written for the user pass through; anything else is hidden. */
const dbMessage = (error: { code?: string; message: string }, fallback: string) =>
  error.code === "22023" || error.code === "P0002" || error.code === "42501" ? error.message : fallback;

const orderSchema = z.object({
  sleeve_id: z.uuid("Choose a sleeve."),
  vendor_id: z.uuid().or(z.literal("")),
  qty: z.coerce.number({ message: "Enter a quantity." }).int("Use a whole number.").min(1, "Enter a quantity.").max(10_000_000),
  unit_cost: z.coerce.number({ message: "Enter a price." }).min(0, "The price cannot be negative.").max(100_000),
  expected_at: day.or(z.literal("")),
  note: z.string().trim().max(300, "Keep the note under 300 characters."),
});

/** A new sleeve purchase order, status Open. Stock does not change yet. */
export async function createSleeveOrder(_prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("purchases");
  const parsed = orderSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("sleeve_orders").insert({
    sleeve_id: v.sleeve_id,
    vendor_id: v.vendor_id || null,
    qty: v.qty,
    unit_cost: v.unit_cost,
    expected_at: v.expected_at || null,
    note: v.note || null,
  });
  if (error) {
    console.error("createSleeveOrder failed:", error.message);
    return { error: "The purchase order could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Open -> In progress (the vendor accepted it), or cancel an order that is not completed. */
export async function moveSleeveOrder(id: string, to: "in_progress" | "cancelled"): Promise<FormState> {
  await requireEdit("purchases");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sleeve_orders")
    .update({ status: to })
    .eq("id", id)
    .in("status", to === "in_progress" ? ["open"] : ["open", "in_progress"])
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("moveSleeveOrder failed:", error.message);
    return { error: "The purchase order could not be updated. It may already be completed." };
  }
  refresh();
  return { ok: true };
}

/** Mark done: only now do the sleeves enter stock. */
export async function completeSleeveOrder(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("purchases");
  const parsed = z
    .object({
      qty_received: z.coerce.number({ message: "Enter the quantity received." }).int("Use a whole number.").min(1, "Enter the quantity received.").max(10_000_000),
      completed_at: day,
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  if (parsed.data.completed_at > todayIST()) {
    return { error: "The received date cannot be in the future.", fields: { completed_at: "This date is in the future." } };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_sleeve_order", {
    p_order: id,
    p_qty: parsed.data.qty_received,
    p_date: parsed.data.completed_at,
  });
  if (error) {
    console.error("completeSleeveOrder failed:", error.message);
    return { error: dbMessage(error, "The purchase order could not be completed. Try again.") };
  }
  refresh();
  return { ok: true };
}

/** Deny a reorder suggestion: it stays hidden for DENY_DAYS days. */
export async function dismissReorder(kind: "item" | "sleeve", id: string): Promise<FormState> {
  await requireEdit("purchases");
  if ((kind !== "item" && kind !== "sleeve") || !z.uuid().safeParse(id).success) return { error: "Unknown suggestion." };
  const until = new Date(Date.now() + DENY_DAYS * 86_400_000);
  const hidden_until = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(until);
  const supabase = await createClient();
  const { error } = await supabase.from("reorder_dismissals").upsert({ kind, ref_id: id, hidden_until }, { onConflict: "kind,ref_id" });
  if (error) {
    console.error("dismissReorder failed:", error.message);
    return { error: "The suggestion could not be hidden. Try again." };
  }
  refresh();
  return { ok: true };
}
