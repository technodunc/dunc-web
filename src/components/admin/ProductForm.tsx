"use client";

import { Missing, Req, useFormGuard } from "./form-guard";

import { ArrowLeft, ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useId, useRef, useState } from "react";
import {
  deleteProduct,
  saveProduct,
  type FormState,
} from "@/app/admin/actions";
import type { ProductRow } from "@/lib/catalog";
import { storageUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/client";
import { FormSection, Stepper } from "./Steps";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};

type Errors = Record<string, string>;

/** Create or edit an item: what DUNC stocks and sells. The shop shows what is entered here. */
export type ProductFacts = {
  sku: string;
  sleeve_id: string | null;
  hsn_code: string;
  gst_percent: number;
  mrp: number;
  can_ml: number;
  shelf_life_months: number;
  reorder_at: number;
  reorder_qty: number;
};

export function ProductForm({
  product,
  facts,
  sleeves,
  backHref,
}: {
  product: ProductRow | null;
  /** SKU, sleeve, tax and shelf life: used by inventory and invoices, not shown on the shop. */
  facts: ProductFacts | null;
  sleeves: { id: string; code: string }[];
  backHref: string;
}) {
  const [state, action, saving] = useActionState<FormState, FormData>(
    saveProduct.bind(null, product?.id ?? null),
    null,
  );
  const errors: Errors = state?.fields ?? {};
  const { bind, missing, locked } = useFormGuard(action);

  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  // A new product's URL name follows its name until the admin edits it.
  const [slugTouched, setSlugTouched] = useState(!!product);
  const [image, setImage] = useState(product?.image_path ?? "");
  const [hero, setHero] = useState(product?.hero_image_path ?? "");
  const [colors, setColors] = useState({
    color_bg: product?.color_bg ?? "#b9d532",
    color_deep: product?.color_deep ?? "#17401a",
    color_soft: product?.color_soft ?? "#e9f2c0",
  });
  const [box, setBox] = useState({
    can_x: product?.can_x ?? 120,
    can_y: product?.can_y ?? 250,
    can_w: product?.can_w ?? 330,
    can_h: product?.can_h ?? 800,
  });
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 md:mb-8">
        <div className="min-w-0">
          <Link
            href={backHref}
            className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"
          >
            <ArrowLeft size={14} aria-hidden />
            Items
          </Link>
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {product ? name || product.name : "New item"}
          </h1>
        </div>
      </div>

      {state?.error && (
        <p
          role="alert"
          className="mb-6 rounded-md border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {state.error}
        </p>
      )}

      <form
        id="product-form"
        action={action}
        {...bind}
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
        noValidate
      >
        <section className="card min-w-0 self-start p-4 sm:p-5">
          <Stepper
            errors={errors}
            saveAnywhere={!!product}
            extra={<Missing labels={missing} />}
            submit={
              <button
                type="submit"
                disabled={saving || locked}
                className="btn btn-primary"
              >
                {saving && (
                  <LoaderCircle size={15} className="spin" aria-hidden />
                )}
                {saving ? "Saving" : product ? "Save changes" : "Create item"}
              </button>
            }
            steps={[
              {
                title: "Basics",
                hint: "The name and words shown on the shop.",
                names: ["name", "slug", "tagline", "description", "status"],
                body: (
                  <>
                    <div className="space-y-4">
                      <Field label="Name" name="name" errors={errors} required>
                        {(p) => (
                          <input
                            {...p}
                            className="input"
                            value={name}
                            maxLength={60}
                            required
                            onChange={(e) => {
                              setName(e.target.value);
                              if (!slugTouched)
                                setSlug(slugify(e.target.value));
                            }}
                          />
                        )}
                      </Field>
                      <Field
                        required
                        label="URL name"
                        name="slug"
                        errors={errors}
                        hint={`The shop page will be /shop/${slug || "your-item"}`}
                      >
                        {(p) => (
                          <input
                            {...p}
                            className="input font-mono"
                            value={slug}
                            maxLength={60}
                            required
                            spellCheck={false}
                            autoCapitalize="none"
                            onChange={(e) => {
                              setSlug(e.target.value);
                              setSlugTouched(true);
                            }}
                          />
                        )}
                      </Field>
                      <Field
                        label="Tagline"
                        name="tagline"
                        errors={errors}
                        hint="A short line under the name, e.g. Fresh. Bright. Cooling."
                      >
                        {(p) => (
                          <input
                            {...p}
                            className="input"
                            defaultValue={product?.tagline ?? ""}
                            maxLength={80}
                          />
                        )}
                      </Field>
                      <Field
                        label="Description"
                        name="description"
                        errors={errors}
                      >
                        {(p) => (
                          <textarea
                            {...p}
                            className="input"
                            rows={3}
                            defaultValue={product?.description ?? ""}
                            maxLength={400}
                          />
                        )}
                      </Field>
                      <Field
                        label="Status"
                        name="status"
                        errors={errors}
                        hint="Drafts are hidden from the shop."
                      >
                        {(p) => (
                          <select
                            {...p}
                            className="input"
                            defaultValue={product?.status ?? "draft"}
                          >
                            <option value="draft">Draft</option>
                            <option value="published">Published</option>
                          </select>
                        )}
                      </Field>
                    </div>
                  </>
                ),
              },
              {
                title: "Stock and tax",
                hint: "Used by purchase orders, stock and invoices. Not shown on the shop.",
                names: [
                  "sku",
                  "sleeve_id",
                  "hsn_code",
                  "gst_percent",
                  "mrp",
                  "can_ml",
                  "shelf_life_months",
                  "reorder_at",
                  "reorder_qty",
                ],
                body: (
                  <>
                    <FormSection title="Identity, sleeve and tax">
                      <div className="space-y-4">
                        <Field
                          label="Item ID (SKU)"
                          name="sku"
                          errors={errors}
                          hint="e.g. DUNC-MM-001. Printed on invoices."
                        >
                          {(p) => (
                            <input
                              {...p}
                              className="input font-mono uppercase"
                              defaultValue={facts?.sku ?? ""}
                              maxLength={30}
                              placeholder="DUNC-MM-001"
                            />
                          )}
                        </Field>
                        <Field
                          label="Sleeve"
                          name="sleeve_id"
                          errors={errors}
                          hint="One sleeve is taken from stock for every can received."
                        >
                          {(p) => (
                            <select
                              {...p}
                              className="input"
                              defaultValue={facts?.sleeve_id ?? ""}
                            >
                              <option value="">No sleeve linked</option>
                              {sleeves.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.code}
                                </option>
                              ))}
                            </select>
                          )}
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                          <Field
                            label="HSN code"
                            name="hsn_code"
                            errors={errors}
                          >
                            {(p) => (
                              <input
                                {...p}
                                className="input font-mono"
                                inputMode="numeric"
                                defaultValue={facts?.hsn_code ?? "22060000"}
                              />
                            )}
                          </Field>
                          <Field
                            label="GST %"
                            name="gst_percent"
                            errors={errors}
                          >
                            {(p) => (
                              <input
                                {...p}
                                className="input font-mono"
                                inputMode="decimal"
                                defaultValue={facts?.gst_percent ?? 18}
                              />
                            )}
                          </Field>
                          <Field
                            label="MRP per can (₹)"
                            name="mrp"
                            errors={errors}
                          >
                            {(p) => (
                              <input
                                {...p}
                                className="input font-mono"
                                inputMode="numeric"
                                defaultValue={facts?.mrp ?? 150}
                              />
                            )}
                          </Field>
                          <Field
                            label="Can size (ml)"
                            name="can_ml"
                            errors={errors}
                          >
                            {(p) => (
                              <input
                                {...p}
                                className="input font-mono"
                                inputMode="numeric"
                                defaultValue={facts?.can_ml ?? 250}
                              />
                            )}
                          </Field>
                        </div>
                        <Field
                          label="Best before (months)"
                          name="shelf_life_months"
                          errors={errors}
                          hint="Counted from the manufacturing date of each lot."
                        >
                          {(p) => (
                            <input
                              {...p}
                              className="input font-mono"
                              inputMode="numeric"
                              defaultValue={facts?.shelf_life_months ?? 6}
                            />
                          )}
                        </Field>
                      </div>
                    </FormSection>
                    <FormSection
                      title="Reorder"
                      hint="When sellable cans fall to this level, the dashboard asks if a purchase order must be raised."
                    >
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <Field
                            label="Reorder level (cans)"
                            name="reorder_at"
                            errors={errors}
                            hint="0 switches the alert off."
                          >
                            {(p) => (
                              <input
                                {...p}
                                className="input font-mono"
                                inputMode="numeric"
                                defaultValue={facts?.reorder_at ?? 0}
                              />
                            )}
                          </Field>
                          <Field
                            label="Order quantity (cans)"
                            name="reorder_qty"
                            errors={errors}
                            hint="Suggested on the order. 24 cans is 1 box."
                          >
                            {(p) => (
                              <input
                                {...p}
                                className="input font-mono"
                                inputMode="numeric"
                                defaultValue={facts?.reorder_qty ?? 0}
                              />
                            )}
                          </Field>
                        </div>
                      </div>
                    </FormSection>
                  </>
                ),
              },
              {
                title: "Shop page",
                hint: "Shown on the product page and used by the shop's search and filters.",
                names: ["tags", "profile", "serve", "syrup", "sort_order"],
                body: (
                  <>
                    <div className="space-y-4">
                      <Field
                        label="Tasting notes"
                        name="tags"
                        errors={errors}
                        hint="Separate with commas: Peppermint, Basil, Lemongrass"
                      >
                        {(p) => (
                          <input
                            {...p}
                            className="input"
                            defaultValue={product?.tags.join(", ") ?? ""}
                          />
                        )}
                      </Field>
                      <Field
                        label="Taste groups"
                        name="profile"
                        errors={errors}
                        hint="The shop's filter chips. Separate with commas: Herbal, Citrus"
                      >
                        {(p) => (
                          <input
                            {...p}
                            className="input"
                            defaultValue={product?.profile.join(", ") ?? ""}
                          />
                        )}
                      </Field>
                      <Field label="How to serve" name="serve" errors={errors}>
                        {(p) => (
                          <textarea
                            {...p}
                            className="input"
                            rows={2}
                            defaultValue={product?.serve ?? ""}
                            maxLength={240}
                          />
                        )}
                      </Field>
                      <Field
                        label="Flavour syrup"
                        name="syrup"
                        errors={errors}
                        hint="Appears in the ingredient list, e.g. Mint Mojito Syrup"
                      >
                        {(p) => (
                          <input
                            {...p}
                            className="input"
                            defaultValue={product?.syrup ?? ""}
                            maxLength={60}
                          />
                        )}
                      </Field>
                      <p className="rounded-md border border-line bg-raised px-3 py-2 text-[13px] text-muted">
                        Prices are set per pack under Online Store. Stock comes
                        from completed purchase orders.
                      </p>
                      <Field
                        label="Position in shop"
                        name="sort_order"
                        errors={errors}
                        hint="Lower numbers come first."
                      >
                        {(p) => (
                          <input
                            {...p}
                            className="input font-mono"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            defaultValue={product?.sort_order ?? 0}
                          />
                        )}
                      </Field>
                    </div>
                  </>
                ),
              },
              {
                title: "Images and colours",
                names: [
                  "image_path",
                  "hero_image_path",
                  "can_x",
                  "can_y",
                  "can_w",
                  "can_h",
                  "color_bg",
                  "color_deep",
                  "color_soft",
                ],
                body: (
                  <>
                    <FormSection
                      title="Images"
                      hint="Stored in Supabase Storage. WebP, PNG or JPG, up to 5 MB each."
                    >
                      <div className="space-y-4">
                        <div className="grid gap-5 sm:grid-cols-2">
                          <ImageField
                            label="Can photo"
                            name="image_path"
                            value={image}
                            onChange={setImage}
                            error={errors.image_path}
                            hint="Portrait photo of the can. Used on cards and wrapped on the 3D can."
                            aspect="aspect-[4/5]"
                            onNatural={setNatural}
                            overlay={
                              natural && (
                                <span
                                  aria-hidden
                                  className="pointer-events-none absolute rounded-sm border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
                                  style={{
                                    left: `${(box.can_x / natural.w) * 100}%`,
                                    top: `${(box.can_y / natural.h) * 100}%`,
                                    width: `${(box.can_w / natural.w) * 100}%`,
                                    height: `${(box.can_h / natural.h) * 100}%`,
                                  }}
                                />
                              )
                            }
                          />
                          <ImageField
                            label="Hero backdrop"
                            name="hero_image_path"
                            value={hero}
                            onChange={setHero}
                            error={errors.hero_image_path}
                            hint="Optional. Soft colour image behind the can on the home page."
                            aspect="aspect-[4/5]"
                          />
                        </div>

                        <fieldset className="mt-1">
                          <legend className="field-label">
                            Label area on the can photo
                          </legend>
                          <p className="field-hint mt-0! mb-3">
                            The white box on the photo above. Move it until it
                            covers the can&apos;s label; the 3D can uses that
                            part of the photo. Values are in pixels of the
                            original image
                            {natural ? ` (${natural.w} × ${natural.h}).` : "."}
                          </p>
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {(
                              [
                                ["can_x", "Left"],
                                ["can_y", "Top"],
                                ["can_w", "Width"],
                                ["can_h", "Height"],
                              ] as const
                            ).map(([key, label]) => (
                              <Field
                                key={key}
                                label={label}
                                name={key}
                                errors={errors}
                              >
                                {(p) => (
                                  <input
                                    {...p}
                                    className="input font-mono"
                                    type="number"
                                    inputMode="numeric"
                                    min={
                                      key === "can_w" || key === "can_h" ? 1 : 0
                                    }
                                    value={box[key]}
                                    onChange={(e) =>
                                      setBox((b) => ({
                                        ...b,
                                        [key]: Number(e.target.value) || 0,
                                      }))
                                    }
                                  />
                                )}
                              </Field>
                            ))}
                          </div>
                        </fieldset>
                      </div>
                    </FormSection>
                    <FormSection
                      title="Colours"
                      hint="Each item has three: they tint its page, card and the 3D can's backdrop."
                    >
                      <div className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-3">
                          {(
                            [
                              ["color_bg", "Can colour", "Bright backdrop"],
                              ["color_deep", "Dark shade", "Text and buttons"],
                              [
                                "color_soft",
                                "Soft shade",
                                "Page and card background",
                              ],
                            ] as const
                          ).map(([key, label, hint]) => (
                            <Field
                              key={key}
                              label={label}
                              name={key}
                              errors={errors}
                              hint={hint}
                            >
                              {(p) => (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="color"
                                    aria-label={`${label} picker`}
                                    value={colors[key]}
                                    onChange={(e) =>
                                      setColors((c) => ({
                                        ...c,
                                        [key]: e.target.value,
                                      }))
                                    }
                                    className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-line-strong bg-surface p-1"
                                  />
                                  <input
                                    {...p}
                                    className="input font-mono"
                                    value={colors[key]}
                                    maxLength={7}
                                    spellCheck={false}
                                    onChange={(e) =>
                                      setColors((c) => ({
                                        ...c,
                                        [key]: e.target.value,
                                      }))
                                    }
                                  />
                                </div>
                              )}
                            </Field>
                          ))}
                        </div>
                      </div>
                    </FormSection>
                  </>
                ),
              },
            ]}
          />
        </section>

        {/* Right column: a preview, and delete */}
        <div className="min-w-0 space-y-6">
          <section aria-label="Preview" className="card overflow-hidden">
            <p className="border-b border-line px-4 py-3 text-sm font-medium">
              Shop card preview
            </p>
            <div className="p-4">
              <div
                className="overflow-hidden rounded-2xl"
                style={{
                  background: colors.color_soft,
                  color: colors.color_deep,
                }}
              >
                <div
                  className="relative aspect-[4/5]"
                  style={{ background: colors.color_bg }}
                >
                  {image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={storageUrl("product-images", image)}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="p-4">
                  <p className="text-2xl font-bold uppercase leading-none tracking-tight">
                    {name || "Item name"}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {product && (
            <section className="card border-danger/40 p-4">
              <h2 className="text-sm font-medium">Delete item</h2>
              <p className="mt-1 text-[13px] text-muted">
                Removes it from the shop along with its reviews. This cannot be
                undone.
              </p>
              {confirmDelete ? (
                <div className="mt-3 flex gap-2">
                  <button
                    type="submit"
                    formAction={deleteProduct.bind(null, product.id)}
                    formNoValidate
                    className="btn btn-danger"
                  >
                    <Trash2 size={15} aria-hidden />
                    Yes, delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="btn"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="btn btn-danger mt-3"
                >
                  <Trash2 size={15} aria-hidden />
                  Delete
                </button>
              )}
            </section>
          )}
        </div>
      </form>
    </>
  );
}

function Field({
  label,
  name,
  hint,
  errors,
  required,
  children,
}: {
  label: string;
  name: string;
  hint?: string;
  required?: boolean;
  errors: Errors;
  children: (props: {
    id: string;
    name: string;
    "aria-invalid": boolean;
    "aria-describedby"?: string;
  }) => React.ReactNode;
}) {
  const id = useId();
  const error = errors[name];
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
        {required && <Req />}
      </label>
      {children({
        id,
        name,
        "aria-invalid": !!error,
        "aria-describedby": error
          ? `${id}-err`
          : hint
            ? `${id}-hint`
            : undefined,
      })}
      {error ? (
        <p id={`${id}-err`} className="field-error">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="field-hint">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/** Uploads straight to the product-images bucket and keeps the file's path. */
function ImageField({
  label,
  name,
  value,
  onChange,
  hint,
  error,
  aspect,
  overlay,
  onNatural,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (path: string) => void;
  hint: string;
  error?: string;
  aspect: string;
  overlay?: React.ReactNode;
  onNatural?: (size: { w: number; h: number }) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    const ext = TYPES[file.type];
    if (!ext) return setProblem("Use a WebP, PNG or JPG image.");
    if (file.size > MAX_BYTES)
      return setProblem("That image is over 5 MB. Use a smaller one.");
    setBusy(true);
    const path = `products/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient()
      .storage.from("product-images")
      .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    setBusy(false);
    if (input.current) input.current.value = "";
    if (error)
      return setProblem(
        "The upload failed. Check your connection and try again.",
      );
    onChange(path);
  };

  const shown = problem ?? error;
  return (
    <div>
      <span className="field-label" id={`${id}-label`}>
        {label}
      </span>
      <input type="hidden" name={name} value={value} />
      {/* The can photo keeps its own shape, so the label box lines up with it. */}
      <div
        className={`relative overflow-hidden rounded-md border border-dashed border-line-strong bg-raised ${value && onNatural ? "" : aspect}`}
      >
        {value ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={storageUrl("product-images", value)}
              alt={`${label} preview`}
              className={
                onNatural
                  ? "block h-auto w-full"
                  : "absolute inset-0 h-full w-full object-cover"
              }
              onLoad={(e) =>
                onNatural?.({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight,
                })
              }
            />
            {overlay}
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted">
            <ImagePlus size={22} strokeWidth={1.6} aria-hidden />
            <span className="text-[13px]">No image yet</span>
          </div>
        )}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface/70">
            <LoaderCircle size={22} className="spin" aria-label="Uploading" />
          </div>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          ref={input}
          id={id}
          type="file"
          accept="image/webp,image/png,image/jpeg"
          className="sr-only"
          aria-labelledby={`${id}-label`}
          onChange={(e) => upload(e.target.files?.[0])}
        />
        <button
          type="button"
          className="btn btn-sm"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {value ? "Replace" : "Upload"}
        </button>
        {value && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={busy}
            onClick={() => onChange("")}
          >
            Remove
          </button>
        )}
      </div>
      {shown ? (
        <p role="alert" className="field-error">
          {shown}
        </p>
      ) : (
        <p className="field-hint">{hint}</p>
      )}
    </div>
  );
}
