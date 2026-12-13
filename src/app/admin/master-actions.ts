"use server";

import { refresh, revalidateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/admin/actions";
import { requireEdit } from "@/lib/admin/auth";
import type { ModuleKey } from "@/lib/admin/access";
import { TAGS } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

// Create, update and delete for the simple lists: sleeves, batches,
// warehouses, coupons. Each action re-checks that the caller is an admin; the
// database's row-level security checks again.

const fieldErrors = (error: z.ZodError) => {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fields[key]) fields[key] = issue.message;
  }
  return fields;
};

const whole = (label: string, min: number, max: number) =>
  z.coerce
    .number({ message: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(min, `${label} cannot be below ${min}.`)
    .max(max, `${label} cannot be above ${max}.`);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const upperCode = (pattern: RegExp, message: string) =>
  z.string().trim().toUpperCase().regex(pattern, message);

// The module each list belongs to: its edit switch guards the list.
const MASTER_MODULE: Record<string, ModuleKey> = {
  sleeves: "purchases",
  batches: "batches",
  warehouses: "distribution",
  coupons: "store",
  customers: "sales",
  vendors: "purchases",
};

const ENTITIES = {
  sleeves: {
    table: "sleeves",
    schema: z.object({
      code: upperCode(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, "Use letters, numbers and hyphens, e.g. SLV-MM-001.").max(30),
      description: z.string().trim().max(200, "Keep the description under 200 characters."),
      low_at: whole("Alert level", 0, 10_000_000),
    }),
    duplicate: { code: "Another sleeve already uses this ID." },
    inUse: "This sleeve is linked to a product or has stock history, so it cannot be deleted.",
    tags: [] as string[],
  },
  batches: {
    table: "batches",
    schema: z.object({
      code: z.string().trim().min(1, "Enter the batch ID.").max(40, "Keep the ID under 40 characters."),
      description: z.string().trim().max(500, "Keep the description under 500 characters."),
    }),
    duplicate: { code: "That batch ID already exists." },
    inUse: "Lots are linked to this batch, so it cannot be deleted.",
    tags: [] as string[],
  },
  warehouses: {
    table: "warehouses",
    schema: z.object({
      name: z.string().trim().min(1, "Enter a name.").max(80, "Keep the name under 80 characters."),
      line1: z.string().trim().max(120, "Keep this under 120 characters."),
      line2: z.string().trim().max(120, "Keep this under 120 characters."),
      city: z.string().trim().min(1, "Enter the city.").max(60),
      state: z.string().trim().min(1, "Enter the state.").max(60),
      pincode: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit PIN code.").or(z.literal("")).transform((v) => v || null),
      pin_prefixes: z
        .string()
        .transform((s) => [...new Set(s.split(/[\s,]+/).filter(Boolean))])
        .pipe(z.array(z.string().regex(/^\d{1,6}$/, "PIN prefixes are 1 to 6 digits, separated by commas.")).max(200)),
      is_active: z.literal("on").optional().transform((v) => v === "on"),
    }),
    duplicate: { name: "Another warehouse already has this name." },
    inUse: "Lots or orders are linked to this warehouse. Switch it off instead of deleting it.",
    tags: [TAGS.cities],
  },
  coupons: {
    table: "coupons",
    schema: z
      .object({
        code: upperCode(/^[A-Z0-9]{3,20}$/, "Use 3 to 20 letters and numbers, no spaces."),
        percent: whole("Percent off", 1, 100),
        valid_from: day,
        valid_until: day,
        max_uses: z.string().trim().regex(/^\d{0,7}$/, "Enter a whole number, or leave empty.").transform((v) => (v ? Number(v) : null)),
        is_active: z.literal("on").optional().transform((v) => v === "on"),
      })
      .refine((v) => v.valid_until >= v.valid_from, { path: ["valid_until"], message: "The end date is before the start date." })
      .refine((v) => v.max_uses === null || v.max_uses > 0, { path: ["max_uses"], message: "Enter 1 or more, or leave empty." }),
    duplicate: { code: "That coupon code already exists." },
    inUse: "Orders used this coupon. Switch it off instead of deleting it.",
    tags: [] as string[],
  },
  customers: {
    table: "customers",
    schema: z.object({
      kind: z.enum(["d2c", "b2b", "sampling"]),
      name: z.string().trim().min(1, "Enter the name.").max(120, "Keep the name under 120 characters."),
      contact_name: z.string().trim().max(80).transform((v) => v || null),
      email: z.email("Enter a valid email address.").or(z.literal("")).transform((v) => v.toLowerCase() || null),
      phone: z.string().trim().max(20, "Keep the phone number under 20 characters.").transform((v) => v || null),
      gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z0-9]{13}$/, "A GSTIN has 15 characters.").or(z.literal("")).transform((v) => v || null),
      line1: z.string().trim().max(120, "Keep this under 120 characters."),
      line2: z.string().trim().max(120, "Keep this under 120 characters."),
      city: z.string().trim().max(60),
      state: z.string().trim().max(60),
      pincode: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit PIN code.").or(z.literal("")).transform((v) => v || null),
      notes: z.string().trim().max(500, "Keep the notes under 500 characters.").transform((v) => v || null),
    }),
    duplicate: { name: "This customer already exists." },
    inUse: "Orders or returns are linked to this customer, so it cannot be deleted.",
    tags: [] as string[],
  },
  vendors: {
    table: "vendors",
    schema: z.object({
      kind: z.enum(["manufacturer", "sleeve", "packaging", "logistics", "service", "other"]),
      name: z.string().trim().min(1, "Enter the name.").max(80, "Keep the name under 80 characters."),
      contact_person: z.string().trim().max(80, "Keep this under 80 characters.").transform((v) => v || null),
      phone: z.string().trim().max(20, "Keep the phone number under 20 characters.").transform((v) => v || null),
      email: z.email("Enter a valid email address.").or(z.literal("")).transform((v) => v.toLowerCase() || null),
      gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z0-9]{13}$/, "A GSTIN has 15 characters.").or(z.literal("")).transform((v) => v || null),
      details: z.string().trim().max(200, "Keep the notes under 200 characters.").transform((v) => v || null),
    }),
    duplicate: { name: "This vendor is already saved." },
    // Purchase orders keep working: their vendor becomes "Not recorded".
    inUse: "This vendor could not be deleted.",
    tags: [] as string[],
  },
} as const;

export type MasterKind = keyof typeof ENTITIES;

export async function saveMaster(kind: MasterKind, id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit(MASTER_MODULE[kind]);
  const entity = ENTITIES[kind];
  if (!entity) return { error: "Unknown list." };
  const parsed = entity.schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };

  const row = parsed.data as Record<string, unknown>;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from(entity.table).update(row).eq("id", id)
    : await supabase.from(entity.table).insert(row);
  if (error) {
    if (error.code === "23505") {
      const [field, message] = Object.entries(entity.duplicate)[0];
      return { error: message, fields: { [field]: message } };
    }
    console.error(`saveMaster(${kind}) failed:`, error.message);
    return { error: "This could not be saved. Try again." };
  }
  entity.tags.forEach((t) => revalidateTag(t, { expire: 0 }));
  refresh();
  return { ok: true };
}

export async function deleteMaster(kind: MasterKind, id: string): Promise<FormState> {
  await requireEdit(MASTER_MODULE[kind]);
  const entity = ENTITIES[kind];
  if (!entity) return { error: "Unknown list." };
  const supabase = await createClient();
  const { error } = await supabase.from(entity.table).delete().eq("id", id);
  if (error) {
    // 23503: another row still points at this one.
    if (error.code === "23503") return { error: entity.inUse };
    console.error(`deleteMaster(${kind}) failed:`, error.message);
    return { error: "This could not be deleted. Try again." };
  }
  entity.tags.forEach((t) => revalidateTag(t, { expire: 0 }));
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Sleeve stock: every change is a new row, never an edited number
// ---------------------------------------------------------------------------
const sleeveMoveSchema = z.object({
  sleeve_id: z.uuid(),
  kind: z.enum(["received", "wasted", "adjust"]),
  qty: whole("Quantity", -10_000_000, 10_000_000).refine((n) => n !== 0, "Enter a quantity."),
  vendor_id: z.uuid().or(z.literal("")),
  note: z.string().trim().max(200, "Keep the note under 200 characters."),
});

export async function addSleeveMovement(_prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("purchases");
  const parsed = sleeveMoveSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  if (v.kind !== "adjust" && v.qty < 0) {
    return { error: "Enter a positive number.", fields: { qty: "Enter a positive number." } };
  }
  if (v.kind === "adjust" && !v.note) {
    return { error: "Say why the count is changing.", fields: { note: "Say why the count is changing." } };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("sleeve_movements").insert({
    sleeve_id: v.sleeve_id,
    kind: v.kind,
    // Received adds; wasted removes; a correction keeps the sign typed.
    qty: v.kind === "wasted" ? -v.qty : v.qty,
    vendor_id: v.kind === "received" && v.vendor_id ? v.vendor_id : null,
    note: v.note || null,
  });
  if (error) {
    console.error("addSleeveMovement failed:", error.message);
    return { error: "The entry could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Settings: company details for invoices, thresholds, alert emails
// ---------------------------------------------------------------------------
const line = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
const SETTINGS = {
  company: z.object({
    legal_name: line(120),
    address: line(300),
    state: line(60),
    state_code: z.string().trim().regex(/^\d{2}$/, "Two digits, e.g. 29 for Karnataka.").or(z.literal("")),
    phone: line(30),
    email: z.email("Enter a valid email address.").or(z.literal("")),
    gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z0-9]{13}$/, "A GSTIN has 15 characters.").or(z.literal("")),
    fssai: z.string().trim().regex(/^\d{14}$/, "An FSSAI number has 14 digits.").or(z.literal("")),
    bank_name: line(80),
    bank_account_name: line(120),
    bank_account_no: z.string().trim().regex(/^\d{6,20}$/, "Digits only.").or(z.literal("")),
    bank_ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "An IFSC has 11 characters, e.g. ABCD0123456.").or(z.literal("")),
    bank_branch: line(160),
    terms: line(1200),
  }),
  thresholds: z.object({
    stock_age_days: whole("Days in warehouse", 1, 365),
    min_sale_days: whole("Days before expiry", 0, 365),
    recall_months: whole("Recall months", 1, 36),
    low_cans: whole("Low stock level", 0, 1_000_000),
  }),
  alerts: z.object({
    emails: z
      .string()
      .transform((s) => [...new Set(s.split(/[\s,;]+/).map((x) => x.toLowerCase()).filter(Boolean))])
      .pipe(z.array(z.email("One of the addresses is not a valid email.")).max(10, "Up to 10 addresses.")),
  }),
} as const;

export type SettingsKey = keyof typeof SETTINGS;

export async function saveSettings(key: SettingsKey, _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("settings");
  const schema = SETTINGS[key];
  if (!schema) return { error: "Unknown settings." };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase
    .from("app_settings")
    .upsert({ key, value: parsed.data, updated_at: new Date().toISOString() });
  if (error) {
    console.error(`saveSettings(${key}) failed:`, error.message);
    return { error: "The settings could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// D2C packs: what the shop sells for each flavour
// ---------------------------------------------------------------------------
const packSchema = z.object({
  product_id: z.uuid(),
  label: z.string().trim().min(1, "Enter a label, e.g. Pack of 6.").max(40, "Keep the label under 40 characters."),
  cans: whole("Cans", 1, 240),
  price: whole("Price", 0, 1_000_000),
  is_active: z.literal("on").optional().transform((v) => v === "on"),
});

export async function savePack(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("store");
  const parsed = packSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();

  // One pack per size for a flavour: the shop's cart tells packs apart by size.
  const { data: siblings } = await supabase
    .from("store_packs")
    .select("id, store_pack_items(product_id, cans)")
    .eq("product_id", v.product_id);
  const clash = (siblings ?? []).some(
    (s) => s.id !== id && s.store_pack_items.length === 1 && s.store_pack_items[0].cans === v.cans,
  );
  if (clash) {
    const message = `This flavour already has a pack of ${v.cans}. Edit that one instead.`;
    return { error: message, fields: { cans: message } };
  }

  const head = { label: v.label, price: v.price, is_active: v.is_active, sort_order: v.cans };
  if (id) {
    const { error } = await supabase.from("store_packs").update(head).eq("id", id);
    const items = error
      ? { error }
      : await supabase.from("store_pack_items").update({ cans: v.cans }).eq("pack_id", id).eq("product_id", v.product_id);
    if (error || items.error) {
      console.error("savePack failed:", (error ?? items.error)?.message);
      return { error: "The pack could not be saved. Try again." };
    }
  } else {
    const { data: pack, error } = await supabase.from("store_packs").insert({ ...head, product_id: v.product_id }).select("id").single();
    if (error || !pack) {
      console.error("savePack failed:", error?.message);
      return { error: "The pack could not be saved. Try again." };
    }
    const items = await supabase.from("store_pack_items").insert({ pack_id: pack.id, product_id: v.product_id, cans: v.cans });
    if (items.error) {
      console.error("savePack items failed:", items.error.message);
      await supabase.from("store_packs").delete().eq("id", pack.id);
      return { error: "The pack could not be saved. Try again." };
    }
  }
  revalidateTag(TAGS.catalog, { expire: 0 });
  refresh();
  return { ok: true };
}

export async function deletePack(id: string): Promise<FormState> {
  await requireEdit("store");
  const supabase = await createClient();
  const { error } = await supabase.from("store_packs").delete().eq("id", id);
  if (error) {
    console.error("deletePack failed:", error.message);
    return { error: "The pack could not be deleted. Switch it off instead." };
  }
  revalidateTag(TAGS.catalog, { expire: 0 });
  refresh();
  return { ok: true };
}
