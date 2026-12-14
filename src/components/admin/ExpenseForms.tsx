"use client";

import { Missing, Req, useFormGuard } from "./form-guard";

import { FormSection } from "./Steps";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  FileText,
  LoaderCircle,
  Paperclip,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { FormState } from "@/app/admin/actions";
import {
  deleteExpense,
  saveCategory,
  saveExpense,
} from "@/app/admin/expense-actions";
import { createClient } from "@/lib/supabase/client";

export type Category = { id: string; name: string; emoji: string };
export type Expense = {
  id: string;
  name: string;
  direction: "outgoing" | "incoming";
  category_id: string | null;
  amount: number;
  party: string | null;
  paid_at: string;
  receipt_path: string | null;
  notes: string | null;
};

// ---------------------------------------------------------------------------
// Emoji picker: a small fixed set, plus a box to paste any other emoji.
// ---------------------------------------------------------------------------
const EMOJI = [
  "🧾",
  "💰",
  "💸",
  "🏦",
  "💳",
  "🧮",
  "📦",
  "🥫",
  "🍋",
  "🌿",
  "🍵",
  "🧊",
  "🏭",
  "🛠️",
  "⚙️",
  "🧪",
  "🚚",
  "✈️",
  "⛽",
  "🛵",
  "📣",
  "📸",
  "🎨",
  "🎁",
  "👥",
  "🧑‍🍳",
  "🤝",
  "🎓",
  "🏠",
  "💡",
  "💧",
  "📶",
  "💻",
  "📱",
  "🖨️",
  "🔒",
  "⚖️",
  "📑",
  "🧹",
  "🍽️",
  "☕",
  "🎉",
  "🩺",
  "🛡️",
  "🔁",
  "📈",
  "🛒",
  "❓",
];

export function EmojiPicker({
  name,
  defaultValue = "🧾",
}: {
  name: string;
  defaultValue?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  // Close on a click outside or on Escape.
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        className="btn w-11 px-0! text-lg"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Emoji: ${value}. Change`}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden>{value}</span>
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Choose an emoji"
          className="card absolute left-0 top-full z-20 mt-2 w-72 p-3 shadow-lg"
        >
          <div className="grid grid-cols-8 gap-1">
            {EMOJI.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={e}
                aria-pressed={e === value}
                className={`flex h-8 w-8 items-center justify-center rounded-md text-lg hover:bg-raised ${
                  e === value ? "bg-raised ring-1 ring-line-strong" : ""
                }`}
                onClick={() => {
                  setValue(e);
                  setOpen(false);
                }}
              >
                <span aria-hidden>{e}</span>
              </button>
            ))}
          </div>
          <label htmlFor={`${id}-own`} className="field-label mt-3">
            Or paste any emoji
          </label>
          <input
            id={`${id}-own`}
            className="input"
            maxLength={16}
            placeholder="🙂"
            onChange={(e) => {
              const v = e.target.value.trim();
              if (v) setValue(v);
            }}
          />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Category add / edit row
// ---------------------------------------------------------------------------
export function CategoryForm({
  category,
  deleteAction,
}: {
  category: Category | null;
  deleteAction?: () => Promise<void>;
}) {
  // The add form is remounted (and so emptied) after each save.
  const [round, setRound] = useState(0);
  const [state, action, saving] = useActionState<FormState, FormData>(
    async (prev, data) => {
      const result = await saveCategory(category?.id ?? null, prev, data);
      if (result?.ok && !category) setRound((n) => n + 1);
      return result;
    },
    null,
  );
  const { bind, locked } = useFormGuard(action);
  const id = useId();

  return (
    <form action={action} noValidate {...bind}>
      <div className="flex items-start gap-2" key={round}>
        <EmojiPicker name="emoji" defaultValue={category?.emoji} />
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="sr-only">
            Category name
          </label>
          <input
            id={id}
            name="name"
            className="input"
            required
            data-label="Category name"
            defaultValue={category?.name}
            maxLength={40}
            placeholder={
              category ? undefined : "New category, e.g. Lab testing"
            }
            aria-invalid={!!state?.fields?.name}
          />
        </div>
        <button
          type="submit"
          disabled={saving || locked}
          className={category ? "btn" : "btn btn-primary"}
        >
          {saving && <LoaderCircle size={15} className="spin" aria-hidden />}
          {category ? "Save" : "Add"}
        </button>
        {deleteAction && (
          <button
            type="submit"
            formAction={deleteAction}
            formNoValidate
            className="btn btn-danger px-2.5!"
            aria-label={`Delete the ${category?.name} category`}
            title="Delete"
          >
            <Trash2 size={15} aria-hidden />
          </button>
        )}
      </div>
      {state?.error && (
        <p role="alert" className="field-error">
          {state.fields?.name ?? state.fields?.emoji ?? state.error}
        </p>
      )}
      {state?.ok && category && (
        <p role="status" className="mt-1.5 text-xs text-success">
          Saved.
        </p>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Saved vendor add / edit row
// ---------------------------------------------------------------------------
export type Vendor = { id: string; name: string; details: string | null };

// ---------------------------------------------------------------------------
// Transaction create / edit
// ---------------------------------------------------------------------------
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "application/pdf": "pdf",
};

/** "2026-12-02T14:30" in India time, for <input type="datetime-local">. */
const toLocalInput = (iso: string | Date) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

export function ExpenseForm({
  expense,
  categories,
  vendors,
  backHref,
  categoriesHref,
  vendorsHref,
  receiptUrl,
  now,
}: {
  expense: Expense | null;
  categories: Category[];
  /** Saved names offered as suggestions; any other name can still be typed. */
  vendors: string[];
  backHref: string;
  categoriesHref: string;
  vendorsHref: string;
  /** Short-lived link to the saved receipt, made on the server. */
  receiptUrl: string | null;
  /** Server time, so the default date does not differ between server and browser. */
  now: string;
}) {
  const [state, action, saving] = useActionState<FormState, FormData>(
    saveExpense.bind(null, expense?.id ?? null),
    null,
  );
  const { bind, missing, locked } = useFormGuard(action);
  const e = state?.fields ?? {};
  const [direction, setDirection] = useState(expense?.direction ?? "outgoing");
  const [party, setParty] = useState(expense?.party ?? "");
  const known = vendors.some(
    (v) => v.toLowerCase() === party.trim().toLowerCase(),
  );
  const [receipt, setReceipt] = useState(expense?.receipt_path ?? "");
  const [preview, setPreview] = useState<{
    url: string;
    image: boolean;
  } | null>(
    receiptUrl && expense?.receipt_path
      ? { url: receiptUrl, image: !expense.receipt_path.endsWith(".pdf") }
      : null,
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setProblem(null);
    const ext = TYPES[f.type];
    if (!ext) return setProblem("Use a JPG, PNG or WebP image, or a PDF.");
    if (f.size > MAX_BYTES)
      return setProblem("That file is over 5 MB. Use a smaller one.");
    setBusy(true);
    const path = `receipts/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient()
      .storage.from("receipts")
      .upload(path, f, { contentType: f.type });
    setBusy(false);
    if (file.current) file.current.value = "";
    if (error)
      return setProblem(
        "The upload failed. Check your connection and try again.",
      );
    setReceipt(path);
    setPreview({ url: URL.createObjectURL(f), image: ext !== "pdf" });
  };

  const outgoing = direction === "outgoing";
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 md:mb-8">
        <div className="min-w-0">
          <Link
            href={backHref}
            className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"
          >
            <ArrowLeft size={14} aria-hidden />
            Expenses
          </Link>
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {expense ? expense.name : "New transaction"}
          </h1>
        </div>
        <button
          type="submit"
          form="expense-form"
          disabled={saving || busy || locked}
          className="btn btn-primary"
        >
          {saving && <LoaderCircle size={15} className="spin" aria-hidden />}
          {saving ? "Saving" : expense ? "Save changes" : "Add transaction"}
        </button>
      </div>

      {state?.error && (
        <p
          role="alert"
          className="mb-6 rounded-md border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {state.error}
        </p>
      )}
      <div className="mb-4 empty:hidden">
        <Missing labels={missing} />
      </div>

      <form
        id="expense-form"
        action={action}
        {...bind}
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
        noValidate
      >
        <section className="card min-w-0 p-4 sm:p-5">
          <FormSection title="What">
            <div className="space-y-4">
              <fieldset>
                <legend className="field-label">Type</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["outgoing", "Money out", ArrowUpRight],
                      ["incoming", "Money in", ArrowDownLeft],
                    ] as const
                  ).map(([value, label, Icon]) => (
                    <label
                      key={value}
                      className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                        direction === value
                          ? value === "outgoing"
                            ? "border-danger bg-danger-soft text-danger"
                            : "border-success bg-success-soft text-success"
                          : "border-line-strong text-muted hover:bg-raised"
                      }`}
                    >
                      <input
                        type="radio"
                        name="direction"
                        value={value}
                        checked={direction === value}
                        onChange={() => setDirection(value)}
                        className="sr-only"
                      />
                      <Icon size={16} aria-hidden />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <label htmlFor="ex-name" className="field-label">
                  Name
                  <Req />
                </label>
                <input
                  id="ex-name"
                  required
                  name="name"
                  className="input"
                  defaultValue={expense?.name}
                  maxLength={80}
                  placeholder="e.g. 500 empty cans"
                  aria-invalid={!!e.name}
                />
                {e.name && <p className="field-error">{e.name}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ex-amount" className="field-label">
                    Amount (₹)
                    <Req />
                  </label>
                  <input
                    id="ex-amount"
                    required
                    name="amount"
                    className="input font-mono"
                    inputMode="decimal"
                    defaultValue={
                      expense
                        ? Number.isInteger(expense.amount)
                          ? expense.amount
                          : expense.amount.toFixed(2)
                        : undefined
                    }
                    placeholder="0.00"
                    aria-invalid={!!e.amount}
                  />
                  {e.amount && <p className="field-error">{e.amount}</p>}
                </div>
                <div>
                  <label htmlFor="ex-cat" className="field-label">
                    Category
                  </label>
                  <select
                    id="ex-cat"
                    name="category_id"
                    className="input"
                    defaultValue={expense?.category_id ?? ""}
                    aria-invalid={!!e.category_id}
                  >
                    <option value="">No category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.emoji} {c.name}
                      </option>
                    ))}
                  </select>
                  {e.category_id ? (
                    <p className="field-error">{e.category_id}</p>
                  ) : (
                    <p className="field-hint">
                      <Link
                        href={categoriesHref}
                        className="underline underline-offset-2 hover:text-fg"
                      >
                        Add or edit categories
                      </Link>
                    </p>
                  )}
                </div>
              </div>
            </div>
          </FormSection>
          <FormSection
            title={outgoing ? "Who was paid, and when" : "Who paid, and when"}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ex-party" className="field-label">
                  {outgoing ? "Paid to" : "Received from"}
                </label>
                <input
                  id="ex-party"
                  name="party"
                  list="ex-vendors"
                  autoComplete="off"
                  className="input"
                  value={party}
                  onChange={(ev) => setParty(ev.target.value)}
                  maxLength={80}
                  placeholder={
                    vendors.length
                      ? "Choose a saved name or type a new one"
                      : outgoing
                        ? "Vendor or person"
                        : "Customer or source"
                  }
                  aria-invalid={!!e.party}
                />
                <datalist id="ex-vendors">
                  {vendors.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
                {e.party ? (
                  <p className="field-error">{e.party}</p>
                ) : party.trim() && !known ? (
                  <label className="field-hint flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      name="save_vendor"
                      className="accent-current"
                    />
                    Save this name for next time
                  </label>
                ) : (
                  <p className="field-hint">
                    {known && "Saved vendor. "}
                    <Link
                      href={vendorsHref}
                      className="underline underline-offset-2 hover:text-fg"
                    >
                      Add or edit saved vendors
                    </Link>
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="ex-when" className="field-label">
                  {outgoing ? "Paid on" : "Received on"}
                  <Req />
                </label>
                <input
                  id="ex-when"
                  required
                  name="paid_at"
                  type="datetime-local"
                  className="input"
                  defaultValue={toLocalInput(expense?.paid_at ?? now)}
                  aria-invalid={!!e.paid_at}
                />
                {e.paid_at ? (
                  <p className="field-error">{e.paid_at}</p>
                ) : (
                  <p className="field-hint">India Standard Time (IST).</p>
                )}
              </div>
            </div>
          </FormSection>
          <FormSection title="Notes">
            <div>
              <label htmlFor="ex-notes" className="sr-only">
                Notes
              </label>
              <textarea
                id="ex-notes"
                name="notes"
                className="input"
                rows={4}
                defaultValue={expense?.notes ?? ""}
                maxLength={1000}
                aria-invalid={!!e.notes}
              />
              {e.notes && <p className="field-error">{e.notes}</p>}
            </div>
          </FormSection>
        </section>

        <div className="space-y-6">
          <section className="card p-4 sm:p-5">
            <h2 className="text-sm font-medium">Receipt</h2>
            <p className="mb-3 mt-0.5 text-[13px] text-muted">
              Photo or PDF, up to 5 MB. Only admins can open it.
            </p>
            <input type="hidden" name="receipt_path" value={receipt} />
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md border border-dashed border-line-strong bg-raised">
              {receipt && preview?.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview.url}
                  alt="Receipt"
                  className="absolute inset-0 h-full w-full object-contain"
                />
              ) : receipt ? (
                <div className="flex flex-col items-center gap-2 text-muted">
                  <FileText size={22} strokeWidth={1.6} aria-hidden />
                  <span className="text-[13px]">PDF attached</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-muted">
                  <Paperclip size={22} strokeWidth={1.6} aria-hidden />
                  <span className="text-[13px]">No receipt yet</span>
                </div>
              )}
              {busy && (
                <div className="absolute inset-0 flex items-center justify-center bg-surface/70">
                  <LoaderCircle
                    size={22}
                    className="spin"
                    aria-label="Uploading"
                  />
                </div>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                ref={file}
                type="file"
                accept="image/webp,image/png,image/jpeg,application/pdf"
                className="sr-only"
                aria-label="Receipt file"
                onChange={(ev) => upload(ev.target.files?.[0])}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={busy}
                onClick={() => file.current?.click()}
              >
                {receipt ? "Replace" : "Upload"}
              </button>
              {receipt && preview && (
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm"
                >
                  Open
                </a>
              )}
              {receipt && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  disabled={busy}
                  onClick={() => setReceipt("")}
                >
                  Remove
                </button>
              )}
            </div>
            {(problem ?? e.receipt_path) && (
              <p role="alert" className="field-error">
                {problem ?? e.receipt_path}
              </p>
            )}
          </section>

          {expense && (
            <section className="card p-4 sm:p-5">
              <h2 className="text-sm font-medium">Delete transaction</h2>
              <p className="mt-0.5 text-[13px] text-muted">
                Removes it and its receipt. This cannot be undone.
              </p>
              {confirmDelete ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="submit"
                    formAction={deleteExpense.bind(null, expense.id)}
                    formNoValidate
                    className="btn btn-danger"
                  >
                    <Trash2 size={15} aria-hidden />
                    Yes, delete it
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="btn"
                  >
                    Keep it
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
