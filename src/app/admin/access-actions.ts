"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/admin/actions";
import { MODULE_KEYS, noAccess, withNeeds } from "@/lib/admin/access";
import { requireAdmin, requireSuperadmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

// Who may open what, and each admin's own profile.

/**
 * Superadmin only: set an admin's view and edit switches for every module.
 * Fields: view_<module> and edit_<module>, present when ticked.
 *
 * The switches are made consistent here, not only in the browser: edit
 * implies view, and a module turns on view for the modules it needs. The
 * database refuses the write unless the caller is the superadmin and the row
 * belongs to someone else.
 */
export async function saveAccess(userId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireSuperadmin();
  if (!z.uuid().safeParse(userId).success) return { error: "Unknown user." };
  if (userId === me.id) return { error: "You cannot change your own access." };

  const supabase = await createClient();
  const { data: target } = await supabase.from("users").select("id, role").eq("id", userId).maybeSingle();
  if (!target || target.role !== "admin") return { error: "Access can be set only for an admin. Change the role first." };

  const asked = noAccess();
  for (const k of MODULE_KEYS) {
    asked[k] = { view: form.get(`view_${k}`) === "on", edit: form.get(`edit_${k}`) === "on" };
  }
  const { access } = withNeeds(asked);
  const now = new Date().toISOString();
  const { error } = await supabase.from("user_access").upsert(
    MODULE_KEYS.map((k) => ({
      user_id: userId,
      module: k,
      can_view: access[k].view,
      can_edit: access[k].edit,
      updated_by: me.id,
      updated_at: now,
    })),
    { onConflict: "user_id,module" },
  );
  if (error) {
    console.error("saveAccess failed:", error.message);
    return { error: "Access could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Any admin: their own name, phone, bio and photo. Nobody else's. */
export async function saveProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireAdmin();
  // A photo is accepted only from the caller's own folder of the avatars bucket.
  const ownPhoto = new RegExp(`^${me.id}/[0-9a-f-]{36}\\.(webp|png|jpg)$`);
  const parsed = z
    .object({
      first_name: z.string().trim().min(1, "Enter your first name.").max(40, "Keep this under 40 characters."),
      last_name: z.string().trim().max(40, "Keep this under 40 characters."),
      phone: z.string().trim().max(20, "Keep the phone number under 20 characters."),
      bio: z.string().trim().max(300, "Keep the bio under 300 characters."),
      avatar_path: z.string().regex(ownPhoto, "Upload the photo again.").or(z.literal("")),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    parsed.error.issues.forEach((i) => (fields[String(i.path[0])] ??= i.message));
    return { error: "Check the highlighted fields.", fields };
  }
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("users")
    .update({
      first_name: v.first_name,
      last_name: v.last_name || null,
      phone: v.phone || null,
      bio: v.bio || null,
      avatar_path: v.avatar_path || null,
    })
    .eq("id", me.id);
  if (error) {
    console.error("saveProfile failed:", error.message);
    return { error: "Your profile could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}
