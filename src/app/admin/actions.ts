"use server";

import { refresh as refreshPage, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminBase, adminHref, requireEdit, requireSuperadmin } from "@/lib/admin/auth";
import { TAGS } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

// Every write the admin portal makes. Each action re-checks that the caller
// is an admin (the database's row-level security checks again), validates
// its input, then refreshes the storefront's cached copy of that data.

export type FormState = {
  ok?: boolean;
  error?: string;
  fields?: Record<string, string>;
  /** Where to go after a successful save. */
  href?: string;
} | null;

/** Drop the storefront's cached copy of these tags and re-render this page. */
const refresh = (...tags: string[]) => {
  tags.forEach((t) => revalidateTag(t, { expire: 0 }));
  refreshPage();
};

const fieldErrors = (error: z.ZodError) => {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fields[key]) fields[key] = issue.message;
  }
  return fields;
};

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------
const list = z
  .string()
  .transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.string().max(40)).max(12, "Keep this to 12 items."));
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour.");
const whole = (label: string, min: number, max: number) =>
  z.coerce
    .number({ message: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(min, `${label} cannot be below ${min}.`)
    .max(max, `${label} cannot be above ${max}.`);
const imagePath = z
  .string()
  .regex(/^products\/[\w./-]+\.(webp|png|jpe?g)$/i, "Upload an image.")
  .max(200);

const productSchema = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(60, "Keep the name under 60 characters."),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens, e.g. mint-mojito.")
    .max(60),
  tagline: z.string().trim().max(80, "Keep the tagline under 80 characters."),
  description: z.string().trim().max(400, "Keep the description under 400 characters."),
  tags: list,
  profile: list,
  serve: z.string().trim().max(240, "Keep this under 240 characters."),
  syrup: z.string().trim().max(60, "Keep this under 60 characters."),
  image_path: imagePath.or(z.literal("")),
  hero_image_path: imagePath.or(z.literal("")),
  color_bg: hex,
  color_deep: hex,
  color_soft: hex,
  can_x: whole("Left", 0, 5000),
  can_y: whole("Top", 0, 5000),
  can_w: whole("Width", 1, 5000),
  can_h: whole("Height", 1, 5000),
  sort_order: whole("Position", 0, 10000),
  status: z.enum(["draft", "published"]),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, "Use letters, numbers and hyphens, e.g. DUNC-MM-001.")
    .max(30),
  sleeve_id: z.uuid().or(z.literal("")),
  hsn_code: z.string().trim().regex(/^\d{4,8}$/, "An HSN code has 4 to 8 digits."),
  gst_percent: z.coerce.number({ message: "GST must be a number." }).min(0, "GST cannot be below 0.").max(40, "GST cannot be above 40."),
  mrp: whole("MRP", 0, 100000),
  can_ml: whole("Can size", 1, 5000),
  shelf_life_months: whole("Best before", 1, 36),
  reorder_at: whole("Reorder level", 0, 1_000_000),
  reorder_qty: whole("Order quantity", 0, 1_000_000),
});

export async function saveProduct(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("items");
  const parsed = productSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { error: "Some fields need attention.", fields: fieldErrors(parsed.error) };
  }
  const v = parsed.data;
  if (v.status === "published" && !v.image_path) {
    return {
      error: "Some fields need attention.",
      fields: { image_path: "Upload a can photo before publishing." },
    };
  }
  const row = {
    ...v,
    image_path: v.image_path || null,
    hero_image_path: v.hero_image_path || null,
    sleeve_id: v.sleeve_id || null,
    updated_at: new Date().toISOString(),
  };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("items").update(row).eq("id", id)
    : await supabase.from("items").insert(row);
  if (error) {
    if (error.code === "23505") {
      return error.message.includes("sku")
        ? { error: "Some fields need attention.", fields: { sku: "Another item already uses this ID." } }
        : { error: "Some fields need attention.", fields: { slug: "Another item already uses this URL name." } };
    }
    console.error("saveProduct failed:", error.message);
    return { error: "The item could not be saved. Try again." };
  }
  refresh(TAGS.catalog);
  redirect(adminHref(await adminBase(), "/items"));
}

export async function deleteProduct(id: string) {
  await requireEdit("items");
  const supabase = await createClient();
  const { error } = await supabase.from("items").delete().eq("id", id);
  if (error) console.error("deleteProduct failed:", error.message);
  refresh(TAGS.catalog, TAGS.reviews);
  redirect(adminHref(await adminBase(), "/items"));
}

/** Quick stock change from the product list. */
export async function setReviewStatus(id: string, status: "approved" | "rejected" | "pending") {
  await requireEdit("store");
  const supabase = await createClient();
  const { error } = await supabase.from("reviews").update({ status }).eq("id", id);
  if (error) console.error("setReviewStatus failed:", error.message);
  refresh(TAGS.reviews);
}

export async function deleteReview(id: string) {
  await requireEdit("store");
  const supabase = await createClient();
  const { data } = await supabase.from("reviews").select("photos").eq("id", id).maybeSingle();
  const photos = (data?.photos as string[] | undefined) ?? [];
  if (photos.length) await supabase.storage.from("review-photos").remove(photos);
  const { error } = await supabase.from("reviews").delete().eq("id", id);
  if (error) console.error("deleteReview failed:", error.message);
  refresh(TAGS.reviews);
}

// ---------------------------------------------------------------------------
// Users: only the superadmin may grant or revoke admin access
// ---------------------------------------------------------------------------
export async function changeRole(_prev: FormState, form: FormData): Promise<FormState> {
  await requireSuperadmin();
  const parsed = z
    .object({
      email: z.string().trim().toLowerCase().email(),
      role: z.enum(["customer", "admin"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { error: "Enter a valid email address.", fields: { email: "Enter a valid email address." } };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_user_role", {
    target_email: parsed.data.email,
    new_role: parsed.data.role,
  });
  if (error) {
    // The database's own messages for the cases a person can cause.
    if (error.code === "42501" || error.code === "22023") return { error: error.message };
    console.error("changeRole failed:", error.message);
    return { error: "The role could not be changed. Try again." };
  }
  // A person who is no longer an admin keeps no module access, so making
  // them an admin again later starts from nothing.
  if (parsed.data.role === "customer") {
    const { data: target } = await supabase.from("users").select("id").eq("email", parsed.data.email).maybeSingle();
    if (target) {
      const { error: clearError } = await supabase.from("user_access").delete().eq("user_id", target.id);
      if (clearError) console.error("changeRole: access not cleared:", clearError.message);
    }
  }
  refreshPage();
  return { ok: true };
}
