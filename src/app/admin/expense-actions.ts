"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/admin/actions";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

// Writes for the expense manager. Each action re-checks that the caller is
// an admin; the database's row-level security checks again.

const fieldErrors = (error: z.ZodError) => {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fields[key]) fields[key] = issue.message;
  }
  return fields;
};

const expenseSchema = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(80, "Keep the name under 80 characters."),
  direction: z.enum(["outgoing", "incoming"]),
  category_id: z.uuid("Choose a category.").or(z.literal("")),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter an amount in rupees, e.g. 1250 or 1250.50.")
    .transform(Number)
    .refine((n) => n > 0, "The amount must be more than zero."),
  party: z.string().trim().max(80, "Keep this under 80 characters."),
  // From <input type="datetime-local">: no time zone, taken as India time.
  paid_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time."),
  receipt_path: z
    .string()
    .regex(/^receipts\/[\w-]+\.(webp|png|jpe?g|pdf)$/i, "Upload the receipt again.")
    .or(z.literal("")),
  notes: z.string().trim().max(1000, "Keep the notes under 1,000 characters."),
  // Ticked when the name should be kept in the saved vendors list.
  save_vendor: z.literal("on").optional(),
});

export async function saveExpense(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = expenseSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { error: "Some fields need attention.", fields: fieldErrors(parsed.error) };
  }
  const v = parsed.data;
  const row = {
    name: v.name,
    direction: v.direction,
    category_id: v.category_id || null,
    amount: v.amount,
    party: v.party || null,
    paid_at: `${v.paid_at}:00+05:30`,
    receipt_path: v.receipt_path || null,
    notes: v.notes || null,
    updated_at: new Date().toISOString(),
  };

  const supabase = await createClient();
  let oldReceipt: string | null = null;
  if (id) {
    const { data } = await supabase.from("expenses").select("receipt_path").eq("id", id).maybeSingle();
    oldReceipt = data?.receipt_path ?? null;
  }
  const { error } = id
    ? await supabase.from("expenses").update(row).eq("id", id)
    : await supabase.from("expenses").insert(row);
  if (error) {
    console.error("saveExpense failed:", error.message);
    return { error: "The transaction could not be saved. Try again." };
  }
  // Keep the name for next time. Already saved (23505) is fine.
  if (v.save_vendor && v.party) {
    const saved = await supabase.from("expense_vendors").insert({ name: v.party });
    if (saved.error && saved.error.code !== "23505") console.error("saving vendor failed:", saved.error.message);
  }
  // A replaced or removed receipt is deleted from storage.
  if (oldReceipt && oldReceipt !== row.receipt_path) {
    await supabase.storage.from("receipts").remove([oldReceipt]);
  }
  redirect(adminHref(await adminBase(), "/expenses"));
}

export async function deleteExpense(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("expenses").select("receipt_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) console.error("deleteExpense failed:", error.message);
  else if (data?.receipt_path) await supabase.storage.from("receipts").remove([data.receipt_path]);
  redirect(adminHref(await adminBase(), "/expenses"));
}

const categorySchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(40, "Keep the name under 40 characters."),
  emoji: z.string().trim().min(1, "Pick an emoji.").max(16, "Pick one emoji."),
});

export async function saveCategory(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = categorySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("expense_categories").update(parsed.data).eq("id", id)
    : await supabase.from("expense_categories").insert(parsed.data);
  if (error) {
    if (error.code === "23505") {
      return { error: "That category already exists.", fields: { name: "Already in the list." } };
    }
    console.error("saveCategory failed:", error.message);
    return { error: "The category could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Transactions in a deleted category stay, with no category. */
export async function deleteCategory(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("expense_categories").delete().eq("id", id);
  if (error) console.error("deleteCategory failed:", error.message);
  refresh();
}

const vendorSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80, "Keep the name under 80 characters."),
  details: z.string().trim().max(200, "Keep the details under 200 characters."),
});

export async function saveVendor(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = vendorSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  const row = { name: parsed.data.name, details: parsed.data.details || null };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("expense_vendors").update(row).eq("id", id)
    : await supabase.from("expense_vendors").insert(row);
  if (error) {
    if (error.code === "23505") {
      return { error: "That vendor is already saved.", fields: { name: "Already in the list." } };
    }
    console.error("saveVendor failed:", error.message);
    return { error: "The vendor could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Transactions keep the name they were saved with. */
export async function deleteVendor(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("expense_vendors").delete().eq("id", id);
  if (error) console.error("deleteVendor failed:", error.message);
  refresh();
}
