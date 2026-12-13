"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/admin/actions";
import { requireEdit } from "@/lib/admin/auth";
import { DOC_CATEGORIES, DOC_MAX_BYTES, DOC_PATH, DOC_TYPES } from "@/lib/admin/docs";
import { todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

// The document register. The file itself is uploaded by the browser straight
// to the private "documents" bucket; these actions keep the list of files.

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(120, "Keep the name under 120 characters."),
  category: z.string().refine((c) => c in DOC_CATEGORIES, "Choose a category."),
  ref: z.string().trim().max(80, "Keep the reference under 80 characters."),
  note: z.string().trim().max(300, "Keep the note under 300 characters."),
  doc_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  path: z.string().regex(DOC_PATH, "Upload the file again."),
  mime: z.string().refine((m) => m in DOC_TYPES, "This file type is not accepted."),
  size_bytes: z.coerce.number().int().min(1, "The file is empty.").max(DOC_MAX_BYTES, "The file is over 10 MB."),
});

export async function addDocument(_prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("docs");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    parsed.error.issues.forEach((i) => (fields[String(i.path[0])] ??= i.message));
    return { error: fields.path ?? fields.mime ?? fields.size_bytes ?? "Check the highlighted fields.", fields };
  }
  const v = parsed.data;
  if (v.doc_date > todayIST()) return { error: "The document date cannot be in the future.", fields: { doc_date: "This date is in the future." } };
  // The extension in the path must be the one that belongs to the file type.
  if (!v.path.endsWith(`.${DOC_TYPES[v.mime]}`)) return { error: "Upload the file again." };

  const supabase = await createClient();
  // A row is added only for a file that is really in the bucket.
  const { error: missing } = await supabase.storage.from("documents").createSignedUrl(v.path, 10);
  if (missing) return { error: "The file was not found. Upload it again." };

  const { error } = await supabase.from("documents").insert({
    name: v.name,
    category: v.category,
    ref: v.ref || null,
    note: v.note || null,
    doc_date: v.doc_date,
    path: v.path,
    mime: v.mime,
    size_bytes: v.size_bytes,
  });
  if (error) {
    console.error("addDocument failed:", error.message);
    await supabase.storage.from("documents").remove([v.path]);
    return { error: "The document could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Removes the row and the file. Invoices and expense receipts are not deleted from here. */
export async function deleteDocument(id: string): Promise<FormState> {
  await requireEdit("docs");
  if (!z.uuid().safeParse(id).success) return { error: "Unknown document." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").delete().eq("id", id).select("path").maybeSingle();
  if (error || !data) {
    if (error) console.error("deleteDocument failed:", error.message);
    return { error: "The document could not be deleted. Try again." };
  }
  await supabase.storage.from("documents").remove([data.path]);
  refresh();
  return { ok: true };
}
