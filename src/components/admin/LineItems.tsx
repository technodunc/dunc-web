"use client";

import { Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";

export type LineField = {
  /** The input is named `<prefix>_<item id>`, which is what the server action reads. */
  prefix: string;
  label: string;
  type?: "number" | "date" | "select";
  placeholder?: string;
  options?: { value: string; label: string }[];
  /** Width out of 12 columns from the sm breakpoint up. */
  span: number;
};

export type LinesDef = {
  /** What one line is about, e.g. the flavours. A thing can be on one line only. */
  items: { value: string; label: string }[];
  /** Label of the chooser, e.g. "Flavour". */
  itemLabel: string;
  itemSpan: number;
  fields: LineField[];
  /** Label of the button, e.g. "Add a flavour". */
  addLabel: string;
  /** A line under a field, by item and then by field prefix (stock on hand, MRP). */
  hints?: Record<string, Record<string, string>>;
  /** The first line, filled in already (an approved reorder suggestion). */
  start?: { item: string; values: Record<string, string | number> };
};

const SPAN: Record<number, string> = {
  2: "sm:col-span-2",
  3: "sm:col-span-3",
  4: "sm:col-span-4",
  5: "sm:col-span-5",
  6: "sm:col-span-6",
};

type Row = { key: number; item: string };

/**
 * Lines that the person adds one at a time: choose the thing, fill its
 * fields, add another. Only the lines on screen are sent with the form.
 */
export function LineItems({
  def,
  errors,
}: {
  def: LinesDef;
  errors?: Record<string, string>;
}) {
  const id = useId();
  const next = useRef(1);
  const [rows, setRows] = useState<Row[]>(() => {
    const first = def.items.find((i) => i.value === def.start?.item) ?? def.items[0];
    return first ? [{ key: 0, item: first.value }] : [];
  });
  const used = new Set(rows.map((r) => r.item));
  const free = def.items.filter((i) => !used.has(i.value));
  const labelOf = (v: string) =>
    def.items.find((i) => i.value === v)?.label ?? "";

  if (def.items.length === 0)
    return <p className="text-sm text-muted">Nothing to choose from yet.</p>;

  return (
    <div>
      <ul className="line-items">
        {rows.map((r, n) => (
          <li key={r.key} className="line-item">
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-12">
              <div className={`min-w-0 ${SPAN[def.itemSpan]}`}>
                <label htmlFor={`${id}-${r.key}-item`} className="field-label">
                  {def.itemLabel}
                </label>
                <select
                  id={`${id}-${r.key}-item`}
                  className="input"
                  value={r.item}
                  onChange={(e) =>
                    setRows((all) =>
                      all.map((x) =>
                        x.key === r.key ? { ...x, item: e.target.value } : x,
                      ),
                    )
                  }
                >
                  {def.items
                    .filter((i) => i.value === r.item || !used.has(i.value))
                    .map((i) => (
                      <option key={i.value} value={i.value}>
                        {i.label}
                      </option>
                    ))}
                </select>
              </div>
              {def.fields.map((f) => {
                const name = `${f.prefix}_${r.item}`;
                const fid = `${id}-${r.key}-${f.prefix}`;
                const error = errors?.[name];
                const hint = def.hints?.[r.item]?.[f.prefix];
                const preset = r.key === 0 && def.start?.item === r.item ? def.start.values[f.prefix] : undefined;
                const common = {
                  id: fid,
                  name,
                  "aria-invalid": !!error,
                  "aria-describedby": error ? `${fid}-e` : hint ? `${fid}-h` : undefined,
                };
                return (
                  <div key={f.prefix} className={`min-w-0 ${SPAN[f.span]}`}>
                    <label htmlFor={fid} className="field-label">
                      {f.label}
                    </label>
                    {f.type === "select" ? (
                      <select {...common} className="input" defaultValue="">
                        {f.options?.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        {...common}
                        type={f.type === "date" ? "date" : "text"}
                        inputMode={f.type === "number" ? "numeric" : undefined}
                        className={`input ${f.type === "number" ? "font-mono" : ""}`}
                        placeholder={f.placeholder}
                        defaultValue={preset ?? ""}
                      />
                    )}
                    {error ? (
                      <p id={`${fid}-e`} role="alert" className="field-error">
                        {error}
                      </p>
                    ) : (
                      hint && (
                        <p id={`${fid}-h`} className="field-hint">
                          {hint}
                        </p>
                      )
                    )}
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              className="btn btn-ghost line-item-remove px-2.5!"
              aria-label={`Remove ${labelOf(r.item)}`}
              title="Remove"
              disabled={rows.length === 1 && n === 0}
              onClick={() =>
                setRows((all) => all.filter((x) => x.key !== r.key))
              }
            >
              <X size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {free.length > 0 ? (
        <button
          type="button"
          className="btn mt-3"
          onClick={() =>
            setRows((all) => [
              ...all,
              { key: next.current++, item: free[0].value },
            ])
          }
        >
          <Plus size={16} aria-hidden />
          {def.addLabel}
        </button>
      ) : (
        <p className="field-hint">
          Every {def.itemLabel.toLowerCase()} is on the list.
        </p>
      )}
    </div>
  );
}
