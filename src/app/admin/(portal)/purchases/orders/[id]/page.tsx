import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  adjustStock,
  cancelLot,
  markInTransit,
  receiveLot,
} from "@/app/admin/stock-actions";
import {
  ActionButton,
  ActionForm,
  type FieldDef,
} from "@/components/admin/MasterForm";
import { fmtDateTime } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { getThresholds } from "@/lib/admin/settings";
import {
  CLASS_BADGE,
  CLASS_LABEL,
  LOT_STATUS,
  MOVE_LABEL,
  cans,
  classify,
  daysBetween,
  fmtDay,
  todayIST,
} from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Purchase order" };

type Line = {
  id: string;
  boxes_ordered: number;
  cans_ordered: number;
  cans_received: number;
  cans_left: number;
  batch_id: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  sampling_only: boolean;
  product: { name: string; sku: string; sleeve_id: string | null } | null;
  batch: { code: string } | null;
};

export default async function LotPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data: lot }, { data: batches }, t] = await Promise.all([
    supabase
      .from("lots")
      .select(
        "id, code, kind, status, mfg_date, ordered_at, expected_at, received_at, note, warehouse:warehouses(name), vendor:vendors(name), customer:customers(name), lot_items(id, boxes_ordered, cans_ordered, cans_received, cans_left, batch_id, mfg_date, expiry_date, sampling_only, product:items(name, sku, sleeve_id), batch:batches(code))",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("batches")
      .select("id, code")
      .order("created_at", { ascending: false }),
    getThresholds(),
  ]);
  if (!lot) notFound();
  const lines = (lot.lot_items as unknown as Line[]).sort((a, b) =>
    (a.product?.name ?? "").localeCompare(b.product?.name ?? ""),
  );
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
  const warehouse = one(lot.warehouse as unknown as { name: string } | null);
  const vendor = one(lot.vendor as unknown as { name: string } | null);
  const customer = one(lot.customer as unknown as { name: string } | null);
  const today = todayIST();
  const open = lot.status === "ordered" || lot.status === "in_transit";
  const st = LOT_STATUS[lot.status];

  const { data: moves } = lines.length
    ? await supabase
        .from("stock_movements")
        .select("id, lot_item_id, kind, cans, note, created_at")
        .in(
          "lot_item_id",
          lines.map((l) => l.id),
        )
        .order("created_at", { ascending: false })
        .limit(200)
    : { data: [] };

  const batchOptions = [
    { value: "", label: "Choose a batch" },
    ...(batches ?? []).map((b) => ({ value: b.id, label: b.code })),
  ];
  const receiveFields: FieldDef[] = [
    {
      name: "received_at",
      required: true,
      section: "Arrival",
      label: "Arrived on",
      type: "date",
      span: 4,
      defaultValue: today,
    },
    ...lines.flatMap((l): FieldDef[] => [
      {
        name: `batch_${l.id}`,
        required: true,
        section: "What arrived",
        sectionHint:
          "Read the batch ID and manufacturing date from the cans, then count them.",
        label: `${l.product?.name}: batch ID`,
        type: "select",
        span: 4,
        options: batchOptions,
        defaultValue: l.batch_id ?? "",
      },
      {
        name: `mfg_${l.id}`,
        required: true,
        section: "What arrived",
        label: "Manufacturing date",
        type: "date",
        span: 4,
        defaultValue: l.mfg_date ?? lot.mfg_date ?? "",
        hint: "Printed on the can.",
      },
      {
        name: `cans_${l.id}`,
        required: true,
        section: "What arrived",
        label: "Cans counted",
        type: "number",
        span: 4,
        defaultValue: l.cans_ordered,
        hint: `Ordered ${cans(l.cans_ordered)} (${l.boxes_ordered} boxes)`,
      },
    ]),
  ];
  const noSleeve = lines
    .filter((l) => !l.product?.sleeve_id)
    .map((l) => l.product?.name);

  return (
    <div className="max-w-4xl">
      <Link
        href={adminHref(
          base,
          lot.kind === "return" ? "/inventory/returns" : "/purchases/orders",
        )}
        className="mb-2 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"
      >
        <ArrowLeft size={14} aria-hidden />
        {lot.kind === "return" ? "Returns" : "Cans"}
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold tracking-tight">
          {lot.code}
        </h1>
        <span className={st?.badge}>
          {lot.kind === "return" ? "Return" : st?.label}
        </span>
        <span className="flex-1" />
        {open && (
          <ActionButton
            action={cancelLot.bind(null, lot.id)}
            done="Purchase order cancelled."
            confirm="Cancel this purchase order? Nothing has been received against it."
            className="btn btn-danger"
          >
            Cancel order
          </ActionButton>
        )}
      </div>

      <dl className="card grid grid-cols-2 gap-x-6 gap-y-4 p-4 sm:grid-cols-4 sm:p-5">
        {(
          [
            ["Warehouse", warehouse?.name ?? "–"],
            [
              lot.kind === "return" ? "Returned by" : "Manufacturer",
              (lot.kind === "return" ? customer?.name : vendor?.name) ??
                "Not recorded",
            ],
            ["Ordered", fmtDay(lot.ordered_at)],
            [
              lot.status === "received" ? "Completed" : "Expected",
              fmtDay(
                lot.status === "received" ? lot.received_at : lot.expected_at,
              ),
            ],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 break-words text-sm">{value}</dd>
          </div>
        ))}
        {lot.note && (
          <div className="col-span-2 sm:col-span-4">
            <dt className="text-xs text-muted">Note</dt>
            <dd className="mt-0.5 text-sm">{lot.note}</dd>
          </div>
        )}
      </dl>

      {lot.status === "ordered" && (
        <section className="card mt-6 p-4 sm:p-5">
          <h2 className="text-sm font-medium">
            The manufacturer accepted the order
          </h2>
          <p className="mb-4 mt-0.5 text-[13px] text-muted">
            Moves the order from Open to In progress. Stock does not change yet.
          </p>
          <ActionForm
            action={markInTransit.bind(null, lot.id)}
            fields={[
              {
                name: "mfg_date",
                label: "Manufacturing date, if you know it",
                type: "date",
                span: 6,
              },
            ]}
            submit="Mark in progress"
            saved="Purchase order is in progress."
            primary={false}
          />
        </section>
      )}

      {open && (
        <section className="card mt-6 p-4 sm:p-5">
          <h2 className="text-sm font-medium">Mark done: the cans arrived</h2>
          <p className="mb-4 mt-0.5 text-[13px] text-muted">
            Check the batch ID and manufacturing date printed on the cans of
            each flavour, and count the cans. This adds them to stock and takes
            one sleeve per can out of sleeve stock. It cannot be undone; fix a
            miscount afterwards with a correction.
          </p>
          {noSleeve.length > 0 && (
            <p className="mb-4 rounded-md border border-line bg-raised px-3 py-2 text-[13px]">
              No sleeve is linked to {noSleeve.join(", ")}, so no sleeves will
              be deducted for {noSleeve.length === 1 ? "it" : "them"}. Link one
              on the item first if you track them.
            </p>
          )}
          {(batches ?? []).length === 0 ? (
            <p className="text-sm">
              Add the batch first under{" "}
              <Link href={adminHref(base, "/batches")} className="underline">
                Batches
              </Link>
              , then come back.
            </p>
          ) : (
            <ActionForm
              action={receiveLot.bind(null, lot.id)}
              fields={receiveFields}
              submit="Mark done and add to stock"
              saved="Purchase order completed. Stock updated."
            />
          )}
        </section>
      )}

      <section className="card mt-6 overflow-hidden">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
          Flavours in this order
        </h2>
        <ul>
          {lines.map((l) => {
            const cls = classify(
              { ...l, received_at: lot.received_at },
              t,
              today,
            );
            const left = l.expiry_date
              ? daysBetween(today, l.expiry_date)
              : null;
            const history = (moves ?? []).filter((m) => m.lot_item_id === l.id);
            return (
              <li key={l.id} className="border-b border-line last:border-0">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{l.product?.name}</p>
                      <p className="text-[13px] text-muted">
                        {lot.status === "received"
                          ? `Batch ${l.batch?.code ?? "–"} · made ${fmtDay(l.mfg_date)} · best before ${fmtDay(l.expiry_date)}${left !== null && left > 0 ? ` (${left} days)` : ""}`
                          : `${l.boxes_ordered} boxes ordered`}
                      </p>
                    </div>
                    {lot.status === "received" && (
                      <span className={CLASS_BADGE[cls]}>
                        {CLASS_LABEL[cls]}
                      </span>
                    )}
                    <span className="font-mono text-sm tabular-nums">
                      {lot.status === "received"
                        ? `${cans(l.cans_left)} / ${cans(l.cans_received)}`
                        : cans(l.cans_ordered)}
                      <span className="font-sans text-xs text-muted">
                        {" "}
                        cans
                      </span>
                    </span>
                  </summary>
                  {lot.status === "received" && (
                    <div className="space-y-5 border-t border-line bg-bg px-4 py-4 sm:px-5">
                      <div>
                        <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                          Damage or correction
                        </h3>
                        <ActionForm
                          action={adjustStock}
                          fields={[
                            {
                              name: "kind",
                              label: "What happened",
                              type: "select",
                              span: 4,
                              options: [
                                {
                                  value: "damage",
                                  label: "Damaged or written off (removes)",
                                },
                                {
                                  value: "adjust",
                                  label: "Correction after a count (+ or −)",
                                },
                              ],
                            },
                            {
                              name: "cans",
                              label: "Cans",
                              type: "number",
                              span: 3,
                            },
                            {
                              name: "note",
                              label: "Reason",
                              span: 5,
                              placeholder: "e.g. 3 cans dented in transit",
                            },
                          ]}
                          submit="Record"
                          saved="Stock updated."
                          primary={false}
                          resetOnSave
                        >
                          <input
                            type="hidden"
                            name="lot_item_id"
                            value={l.id}
                          />
                        </ActionForm>
                      </div>
                      <div>
                        <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                          Every change to this stock
                        </h3>
                        <ul className="card divide-y divide-line">
                          {history.map((m) => (
                            <li
                              key={m.id}
                              className="flex items-baseline gap-3 px-3 py-2 text-[13px]"
                            >
                              <span
                                className={`w-16 shrink-0 text-right font-mono tabular-nums ${m.cans > 0 ? "text-success" : ""}`}
                              >
                                {m.cans > 0 ? "+" : "−"}
                                {cans(Math.abs(m.cans))}
                              </span>
                              <span className="min-w-0 flex-1 truncate">
                                {MOVE_LABEL[m.kind] ?? m.kind}
                                {m.note && (
                                  <span className="text-muted">
                                    {" "}
                                    · {m.note}
                                  </span>
                                )}
                              </span>
                              <span className="shrink-0 text-xs text-muted">
                                {fmtDateTime(m.created_at)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </details>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
