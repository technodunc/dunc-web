"use client";

import { Missing, Req, useFormGuard } from "./form-guard";

import { LoaderCircle, Upload } from "lucide-react";
import { FormSection } from "./Steps";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { addDocument } from "@/app/admin/doc-actions";
import { DOC_CATEGORIES, DOC_MAX_BYTES, DOC_TYPES } from "@/lib/admin/docs";
import { createClient } from "@/lib/supabase/client";

/** Upload one file and add it to the document register. */
export function DocUpload({ today }: { today: string }) {
  const id = useId();
  const [busy, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (data: FormData, el?: HTMLFormElement) => {
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0)
      return setErrors({ file: "Choose a file." });
    const ext = DOC_TYPES[file.type];
    if (!ext)
      return setErrors({
        file: "Use a PDF, image (WebP, PNG, JPG), CSV, Word (.docx) or Excel (.xlsx) file.",
      });
    if (file.size > DOC_MAX_BYTES)
      return setErrors({ file: "That file is over 10 MB." });
    setErrors({});
    start(async () => {
      const supabase = createClient();
      const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage
        .from("documents")
        .upload(path, file, { contentType: file.type });
      if (error) {
        toast.error("The upload failed. Check your connection and try again.");
        return;
      }
      data.delete("file");
      data.set("path", path);
      data.set("mime", file.type);
      data.set("size_bytes", String(file.size));
      if (!String(data.get("name") ?? "").trim())
        data.set("name", file.name.replace(/\.[^.]+$/, "").slice(0, 120));
      const result = await addDocument(null, data);
      if (result?.ok) {
        toast.success("Document added.");
        // Empty the form; the input event locks Save again until a new file is chosen.
        el?.reset();
        el?.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        // The file is not in the register, so it must not stay in storage.
        await supabase.storage.from("documents").remove([path]);
        setErrors(result?.fields ?? {});
        toast.error(result?.error ?? "The document could not be saved.");
      }
    });
  };

  const { bind, missing, locked } = useFormGuard(submit);
  const err = (name: string) =>
    errors[name] && (
      <p role="alert" className="field-error">
        {errors[name]}
      </p>
    );
  return (
    <form action={submit} noValidate {...bind}>
      <FormSection title="File">
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label htmlFor={`${id}-file`} className="field-label">
              File
              <Req />
            </label>
            <input
              id={`${id}-file`}
              name="file"
              type="file"
              required
              accept={Object.keys(DOC_TYPES).join(",")}
              className="input py-1.5 file:mr-3 file:rounded file:border-0 file:bg-raised file:px-2 file:py-1 file:text-[13px]"
              aria-invalid={!!errors.file}
            />
            {err("file") || (
              <p className="field-hint">
                PDF, image, CSV, Word or Excel. Up to 10 MB.
              </p>
            )}
          </div>
          <div className="sm:col-span-6">
            <label htmlFor={`${id}-name`} className="field-label">
              Name
            </label>
            <input
              id={`${id}-name`}
              name="name"
              className="input"
              maxLength={120}
              placeholder="Empty = the file's own name"
              aria-invalid={!!errors.name}
            />
            {err("name")}
          </div>
        </div>
      </FormSection>
      <FormSection title="Filing" hint="How people find this document later.">
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label htmlFor={`${id}-cat`} className="field-label">
              Category
            </label>
            <select
              id={`${id}-cat`}
              name="category"
              className="input"
              defaultValue="purchase"
            >
              {Object.entries(DOC_CATEGORIES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            {err("category")}
          </div>
          <div className="sm:col-span-4">
            <label htmlFor={`${id}-ref`} className="field-label">
              Reference
            </label>
            <input
              id={`${id}-ref`}
              name="ref"
              className="input"
              maxLength={80}
              placeholder="Order, invoice or vendor it belongs to"
              aria-invalid={!!errors.ref}
            />
            {err("ref")}
          </div>
          <div className="sm:col-span-4">
            <label htmlFor={`${id}-date`} className="field-label">
              Document date
            </label>
            <input
              id={`${id}-date`}
              name="doc_date"
              type="date"
              className="input"
              defaultValue={today}
              max={today}
              aria-invalid={!!errors.doc_date}
            />
            {err("doc_date")}
          </div>
          <div className="sm:col-span-12">
            <label htmlFor={`${id}-note`} className="field-label">
              Note
            </label>
            <input
              id={`${id}-note`}
              name="note"
              className="input"
              maxLength={300}
              aria-invalid={!!errors.note}
            />
            {err("note")}
          </div>
        </div>
      </FormSection>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={busy || locked}
          className="btn btn-primary"
        >
          {busy ? (
            <LoaderCircle size={15} className="spin" aria-hidden />
          ) : (
            <Upload size={15} aria-hidden />
          )}
          Upload document
        </button>
        <Missing labels={missing} />
      </div>
    </form>
  );
}
