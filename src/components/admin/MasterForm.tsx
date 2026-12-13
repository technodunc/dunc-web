"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import type { FormState } from "@/app/admin/actions";
import {
  deleteMaster,
  saveMaster,
  type MasterKind,
} from "@/app/admin/master-actions";
import { Missing, Req, useFormGuard } from "./form-guard";
import { LineItems, type LinesDef } from "./LineItems";
import { FormSection, Stepper } from "./Steps";

export type FieldDef = {
  name: string;
  label: string;
  type?:
    "text" | "number" | "date" | "select" | "checkbox" | "textarea" | "lines";
  /** For type "lines": rows the person adds one at a time. */
  lines?: LinesDef;
  placeholder?: string;
  hint?: string;
  /** Width out of 12 columns from the sm breakpoint up. */
  span?: number;
  mono?: boolean;
  options?: { value: string; label: string }[];
  defaultValue?: string | number | boolean;
  /** Mandatory: marked with * and needed before the form can be saved. */
  required?: boolean;
  /** Sub-heading. Fields that follow each other with the same section form one group. */
  section?: string;
  /** A line under the sub-heading. Read from the first field of the group. */
  sectionHint?: string;
};

type Group = { title?: string; hint?: string; fields: FieldDef[] };

/** Fields in order, cut into groups where the section name changes. */
function groupsOf(fields: FieldDef[]): Group[] {
  const groups: Group[] = [];
  for (const f of fields) {
    const last = groups.at(-1);
    if (last && last.title === f.section) last.fields.push(f);
    else groups.push({ title: f.section, hint: f.sectionHint, fields: [f] });
  }
  return groups;
}

type Values = Record<string, string | number | boolean | null | undefined>;

const SPAN: Record<number, string> = {
  2: "sm:col-span-2",
  3: "sm:col-span-3",
  4: "sm:col-span-4",
  5: "sm:col-span-5",
  6: "sm:col-span-6",
  8: "sm:col-span-8",
  12: "sm:col-span-12",
};

/** The labelled inputs for a list of fields, with server-side errors under each. */
export function Fields({
  fields,
  values,
  errors,
}: {
  fields: FieldDef[];
  values?: Values | null;
  errors?: Record<string, string>;
}) {
  const groups = groupsOf(fields);
  if (groups.length === 1 && !groups[0].title)
    return <FieldGrid fields={fields} values={values} errors={errors} />;
  return (
    <>
      {groups.map((g, i) =>
        g.title ? (
          <FormSection key={g.title} title={g.title} hint={g.hint}>
            <FieldGrid fields={g.fields} values={values} errors={errors} />
          </FormSection>
        ) : (
          <div key={i} className="form-section">
            <FieldGrid fields={g.fields} values={values} errors={errors} />
          </div>
        ),
      )}
    </>
  );
}

function FieldGrid({
  fields,
  values,
  errors,
}: {
  fields: FieldDef[];
  values?: Values | null;
  errors?: Record<string, string>;
}) {
  const id = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-12">
      {fields.map((f) => {
        const fid = `${id}-${f.name}`;
        const value = values?.[f.name] ?? f.defaultValue ?? "";
        const error = errors?.[f.name];
        const common = {
          id: fid,
          name: f.name,
          "aria-invalid": !!error,
          "aria-describedby": error
            ? `${fid}-e`
            : f.hint
              ? `${fid}-h`
              : undefined,
          required: f.required || undefined,
        };
        if (f.type === "lines" && f.lines)
          return (
            <div key={f.name} className="min-w-0 sm:col-span-12">
              <LineItems def={f.lines} errors={errors} />
            </div>
          );
        return (
          <div key={f.name} className={`min-w-0 ${SPAN[f.span ?? 6]}`}>
            {f.type === "checkbox" ? (
              <label className="flex h-full items-center gap-2 pt-5 text-sm">
                <input
                  {...common}
                  type="checkbox"
                  defaultChecked={
                    values ? !!values[f.name] : f.defaultValue !== false
                  }
                  className="h-4 w-4 accent-[var(--fg)]"
                />
                {f.label}
              </label>
            ) : (
              <>
                <label htmlFor={fid} className="field-label">
                  {f.label}
                  {f.required && <Req />}
                </label>
                {f.type === "select" ? (
                  <select
                    {...common}
                    className="input"
                    defaultValue={String(value)}
                  >
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea
                    {...common}
                    className="input min-h-20 py-2"
                    defaultValue={String(value)}
                    placeholder={f.placeholder}
                  />
                ) : (
                  <input
                    {...common}
                    type={f.type === "date" ? "date" : "text"}
                    inputMode={f.type === "number" ? "numeric" : undefined}
                    className={`input ${f.mono || f.type === "number" ? "font-mono" : ""}`}
                    defaultValue={
                      Array.isArray(value) ? value.join(", ") : String(value)
                    }
                    placeholder={f.placeholder}
                  />
                )}
              </>
            )}
            {error ? (
              <p id={`${fid}-e`} role="alert" className="field-error">
                {error}
              </p>
            ) : (
              f.hint && (
                <p id={`${fid}-h`} className="field-hint">
                  {f.hint}
                </p>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Any server action that takes a form and answers with a FormState. */
export function ActionForm({
  action,
  fields,
  values,
  submit,
  saved,
  primary = true,
  resetOnSave = false,
  steps = false,
  children,
  extra,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  fields: FieldDef[];
  values?: Values | null;
  submit: string;
  /** Toast shown after a successful save. */
  saved: string;
  primary?: boolean;
  resetOnSave?: boolean;
  /** Show one section at a time, with a timeline. "edit" also keeps the save button on every step. */
  steps?: boolean | "edit";
  /** Hidden inputs and the like. */
  children?: React.ReactNode;
  /** Extra buttons beside the submit button. */
  extra?: React.ReactNode;
}) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [state, run, saving] = useActionState<FormState, FormData>(
    async (prev, data) => {
      const result = await action(prev, data);
      if (result?.ok) {
        toast.success(saved);
        if (result.href) router.push(result.href);
        else if (resetOnSave) setRound((n) => n + 1);
      } else if (result?.error) {
        toast.error(result.error);
      }
      return result;
    },
    null,
  );

  const { bind, missing, locked } = useFormGuard(run);
  const groups = groupsOf(fields);
  const stepped = !!steps && groups.length > 1;
  const button = (
    <button
      type="submit"
      disabled={saving || locked}
      className={primary ? "btn btn-primary" : "btn"}
    >
      {saving && <LoaderCircle size={15} className="spin" aria-hidden />}
      {submit}
    </button>
  );

  return (
    <form action={run} noValidate key={round} {...bind}>
      {children}
      {stepped ? (
        <Stepper
          errors={state?.fields}
          saveAnywhere={steps === "edit"}
          submit={button}
          extra={
            <>
              {extra}
              <Missing labels={missing} />
            </>
          }
          steps={groups.map((g) => ({
            title: g.title ?? "Details",
            hint: g.hint,
            names: g.fields.flatMap((f) =>
              f.lines ? f.lines.items.flatMap((i) => f.lines!.fields.map((l) => `${l.prefix}_${i.value}`)) : [f.name],
            ),
            body: (
              <FieldGrid
                fields={g.fields}
                values={values}
                errors={state?.fields}
              />
            ),
          }))}
        />
      ) : (
        <>
          <Fields fields={fields} values={values} errors={state?.fields} />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {button}
            {extra}
            <Missing labels={missing} />
          </div>
        </>
      )}
    </form>
  );
}

/** Add or edit one row of a simple list (sleeves, batches, warehouses, coupons). */
export function MasterForm({
  kind,
  row,
  fields,
  noun,
  steps = false,
}: {
  kind: MasterKind;
  row: (Values & { id: string }) | null;
  fields: FieldDef[];
  /** "sleeve", "batch": used in messages. */
  noun: string;
  /** Add a new row one section at a time. An existing row always shows every section. */
  steps?: boolean;
}) {
  const [deleting, startDelete] = useTransition();
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);
  const remove = () => {
    if (!row || !window.confirm(`Delete this ${noun}? This cannot be undone.`))
      return;
    startDelete(async () => {
      const result = await deleteMaster(kind, row.id);
      if (result?.error) toast.error(result.error);
      else toast.success(`${Noun} deleted.`);
    });
  };

  return (
    <ActionForm
      action={saveMaster.bind(null, kind, row?.id ?? null)}
      fields={fields}
      values={row}
      submit={row ? "Save" : `Add ${noun}`}
      saved={row ? `${Noun} saved.` : `${Noun} added.`}
      primary={!row}
      resetOnSave={!row}
      steps={steps && !row}
      extra={
        row && (
          <button
            type="button"
            onClick={remove}
            disabled={deleting}
            className="btn btn-danger px-2.5!"
            aria-label={`Delete this ${noun}`}
            title="Delete"
          >
            {deleting ? (
              <LoaderCircle size={15} className="spin" aria-hidden />
            ) : (
              <Trash2 size={15} aria-hidden />
            )}
          </button>
        )
      }
    />
  );
}

/** A button that runs a server action and reports the result as a toast. */
export function ActionButton({
  action,
  children,
  done,
  confirm,
  className = "btn",
  title,
}: {
  action: () => Promise<FormState>;
  children: React.ReactNode;
  /** Toast shown on success. */
  done: string;
  /** Ask this before running. */
  confirm?: string;
  className?: string;
  title?: string;
}) {
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      className={className}
      title={title}
      aria-label={title}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const result = await action();
          if (result?.error) toast.error(result.error);
          else toast.success(done);
        });
      }}
    >
      {busy && <LoaderCircle size={15} className="spin" aria-hidden />}
      {children}
    </button>
  );
}
