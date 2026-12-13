"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

export type Filters = {
  q: string;
  type: string;
  category: string;
  min: string;
  max: string;
  from: string;
  to: string;
};

/**
 * Search box with a Filters button. The other filters stay folded away until
 * the button is pressed; the button shows how many are in use. A plain GET
 * form, so the filters live in the address and survive a reload.
 */
export function ExpenseFilters({
  action,
  filters: f,
  categories,
}: {
  action: string;
  filters: Filters;
  categories: { id: string; name: string; emoji: string }[];
}) {
  const active = [f.type, f.category, f.min || f.max, f.from || f.to].filter(
    Boolean,
  ).length;
  const [open, setOpen] = useState(false);
  const panel = useId();

  return (
    <form action={action} method="get" className="mt-6">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="f-q" className="sr-only">
            Search transactions
          </label>
          <Search
            size={15}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            id="f-q"
            name="q"
            type="search"
            className="input pl-9!"
            defaultValue={f.q}
            placeholder="Search by name or who was paid"
          />
        </div>
        <button
          type="button"
          className="btn shrink-0"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen((o) => !o)}
        >
          <SlidersHorizontal size={15} aria-hidden />
          Filters
          {active > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-fg px-1.5 text-[11px] font-semibold text-bg">
              {active}
              <span className="sr-only"> in use</span>
            </span>
          )}
        </button>
        {(active > 0 || f.q) && (
          <Link
            href={action}
            className="btn btn-ghost shrink-0 px-2.5!"
            aria-label="Clear search and filters"
            title="Clear"
          >
            <X size={16} aria-hidden />
          </Link>
        )}
      </div>

      {/* Kept in the page while closed, so its values are still submitted with a search. */}
      <div id={panel} hidden={!open} className="card mt-2 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="f-type" className="field-label">
              Type
            </label>
            <select
              id="f-type"
              name="type"
              className="input"
              defaultValue={f.type}
            >
              <option value="">Money in and out</option>
              <option value="outgoing">Money out</option>
              <option value="incoming">Money in</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-cat" className="field-label">
              Category
            </label>
            <select
              id="f-cat"
              name="category"
              className="input"
              defaultValue={f.category}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
              <option value="none">No category</option>
            </select>
          </div>
          <fieldset>
            <legend className="field-label">Amount (₹)</legend>
            <div className="flex items-center gap-2">
              <input
                name="min"
                className="input font-mono"
                inputMode="decimal"
                defaultValue={f.min}
                placeholder="From"
                aria-label="Amount from"
              />
              <span aria-hidden className="text-muted">
                –
              </span>
              <input
                name="max"
                className="input font-mono"
                inputMode="decimal"
                defaultValue={f.max}
                placeholder="To"
                aria-label="Amount to"
              />
            </div>
          </fieldset>
          <fieldset className="sm:col-span-2 lg:col-span-3">
            <legend className="field-label">Date</legend>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                name="from"
                type="date"
                className="input sm:max-w-48"
                defaultValue={f.from}
                aria-label="Date from"
              />
              <span aria-hidden className="hidden text-muted sm:block">
                –
              </span>
              <input
                name="to"
                type="date"
                className="input sm:max-w-48"
                defaultValue={f.to}
                aria-label="Date to"
              />
            </div>
          </fieldset>
        </div>
        <div className="mt-4 flex gap-2">
          <button type="submit" className="btn btn-primary btn-sm">
            Apply
          </button>
          <Link href={action} className="btn btn-sm">
            Reset
          </Link>
        </div>
      </div>
    </form>
  );
}
