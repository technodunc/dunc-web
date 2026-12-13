"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

export type PoRow = {
  key: string;
  href: string;
  code: string;
  type: "Cans" | "Sleeves";
  what: string;
  vendor: string;
  ordered: string;
  qty: string;
  value: string;
  status: string;
  statusLabel: string;
  statusBadge: string;
};

const STATUSES = [
  ["open", "Open"],
  ["in_progress", "In progress"],
  ["completed", "Completed"],
  ["cancelled", "Cancelled"],
] as const;
const TYPES = ["Cans", "Sleeves"] as const;

/** The purchase order table with its search box and a fold of filters. */
export function PurchaseOrderList({ rows }: { rows: PoRow[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [open, setOpen] = useState(false);
  const id = useId();

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = rows.filter((r) => {
    const text =
      `${r.code} ${r.what} ${r.vendor} ${r.type} ${r.statusLabel}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const ofType = found.filter((r) => !type || r.type === type);
  const shown = ofType.filter((r) => !status || r.status === status);
  const active = (status ? 1 : 0) + (type ? 1 : 0);
  const clear = () => {
    setQ("");
    setStatus("");
    setType("");
  };
  const chip = (on: boolean) => `btn btn-sm ${on ? "btn-primary" : ""}`;

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:px-4">
        <div className="relative min-w-48 flex-1">
          <Search
            size={15}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="input pl-9!"
            placeholder="Search by order, flavour, sleeve or vendor"
            aria-label="Search purchase orders"
          />
        </div>
        <button
          type="button"
          className="btn"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
        >
          <SlidersHorizontal size={15} aria-hidden />
          Filters
          {active > 0 && <span className="badge">{active}</span>}
        </button>
        {(active > 0 || q) && (
          <button type="button" className="btn btn-ghost" onClick={clear}>
            <X size={15} aria-hidden />
            Clear
          </button>
        )}
      </div>

      <div
        id={id}
        hidden={!open}
        className="filter-fold border-b border-line bg-bg px-3 py-3 sm:px-4"
      >
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <div role="group" aria-label="Status">
            <p className="field-label">Status</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={chip(!status)}
                aria-pressed={!status}
                onClick={() => setStatus("")}
              >
                All · {ofType.length}
              </button>
              {STATUSES.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={chip(status === key)}
                  aria-pressed={status === key}
                  onClick={() => setStatus(key)}
                >
                  {label} · {ofType.filter((r) => r.status === key).length}
                </button>
              ))}
            </div>
          </div>
          <div role="group" aria-label="Type">
            <p className="field-label">Type</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={chip(!type)}
                aria-pressed={!type}
                onClick={() => setType("")}
              >
                Cans and sleeves
              </button>
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={chip(type === t)}
                  aria-pressed={type === t}
                  onClick={() => setType(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p
        className="border-b border-line px-4 py-2 text-[13px] text-muted"
        role="status"
      >
        {shown.length === rows.length
          ? `${rows.length} ${rows.length === 1 ? "order" : "orders"}`
          : `${shown.length} of ${rows.length} orders`}
        {status && ` · ${STATUSES.find(([k]) => k === status)?.[1]}`}
        {type && ` · ${type}`}
      </p>

      {shown.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">
          No purchase orders match. Change the search or clear the filters.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line bg-raised text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Order
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  For
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Vendor
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Ordered
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  Quantity
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  Value
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr
                  key={r.key}
                  className="relative border-b border-line last:border-0 hover:bg-raised"
                >
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <Link
                      href={r.href}
                      className="font-mono text-[13px] font-medium after:absolute after:inset-0 after:content-['']"
                    >
                      {r.code}
                    </Link>
                  </td>
                  <td className="max-w-[260px] px-4 py-2.5">
                    <span className="badge mr-2">{r.type}</span>
                    <span className="text-[13px]">{r.what}</span>
                  </td>
                  <td className="px-4 py-2.5 text-[13px] text-muted">
                    {r.vendor}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-[13px] text-muted">
                    {r.ordered}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">
                    {r.qty}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">
                    {r.value}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={r.statusBadge}>{r.statusLabel}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
