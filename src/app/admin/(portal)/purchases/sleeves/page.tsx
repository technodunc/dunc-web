import type { Metadata } from "next";
import { addSleeveMovement } from "@/app/admin/master-actions";
import {
  completeSleeveOrder,
  createSleeveOrder,
  moveSleeveOrder,
} from "@/app/admin/purchase-actions";
import {
  ActionButton,
  ActionForm,
  MasterForm,
  type FieldDef,
} from "@/components/admin/MasterForm";
import { PageHeader, fmtDateTime, inrExact } from "@/components/admin/ui";
import { requireAccess } from "@/lib/admin/auth";
import { PO_STATUS, fmtDay, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sleeves" };

const FIELDS: FieldDef[] = [
  {
    name: "code",
    required: true,
    label: "Sleeve ID",
    placeholder: "e.g. SLV-MM-001",
    span: 4,
    mono: true,
  },
  {
    name: "description",
    label: "Description",
    placeholder: "e.g. Mint Mojito 250 ml heat sleeve",
    span: 5,
  },
  {
    name: "low_at",
    label: "Alert at or below",
    type: "number",
    span: 3,
    defaultValue: 2000,
  },
];

const KIND: Record<string, string> = {
  received: "Received",
  used: "Used on cans",
  wasted: "Wasted",
  adjust: "Correction",
};

type Order = {
  id: string;
  code: string;
  sleeve_id: string;
  qty: number;
  qty_received: number | null;
  unit_cost: number;
  status: string;
  ordered_at: string;
  expected_at: string | null;
  completed_at: string | null;
  note: string | null;
  vendor: { name: string } | null;
};

export default async function Sleeves({
  searchParams,
}: {
  searchParams: Promise<{ sleeve?: string; qty?: string }>;
}) {
  const admin = await requireAccess("purchases");
  const canEdit = admin.access.purchases.edit;
  // Filled in when the order comes from an approved reorder suggestion.
  const want = await searchParams;
  const supabase = await createClient();
  const [
    { data, error },
    { data: stock },
    { data: products },
    { data: vendors },
    { data: moves },
    { data: orderRows },
  ] = await Promise.all([
    supabase
      .from("sleeves")
      .select("id, code, description, low_at")
      .order("code"),
    supabase.from("sleeve_stock").select("sleeve_id, qty"),
    supabase
      .from("items")
      .select("name, sleeve_id")
      .not("sleeve_id", "is", null),
    supabase.from("vendors").select("id, name, kind").order("name"),
    supabase
      .from("sleeve_movements")
      .select("id, sleeve_id, kind, qty, note, created_at")
      .order("created_at", { ascending: false })
      .limit(400),
    supabase
      .from("sleeve_orders")
      .select(
        "id, code, sleeve_id, qty, qty_received, unit_cost, status, ordered_at, expected_at, completed_at, note, vendor:vendors(name)",
      )
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  const sleeves = data ?? [];
  const orders = (orderRows ?? []) as unknown as Order[];
  const codeOf = (id: string) =>
    sleeves.find((x) => x.id === id)?.code ?? "Sleeve";
  const printers = (vendors ?? []).filter(
    (v) => v.kind === "sleeve" || v.kind === "packaging",
  );
  const vendorOptions = [
    { value: "", label: "Not recorded" },
    ...(printers.length ? printers : (vendors ?? [])).map((v) => ({
      value: v.id,
      label: v.name,
    })),
  ];
  const orderFields: FieldDef[] = [
    {
      name: "sleeve_id",
      required: true,
      section: "What to order",
      label: "Sleeve",
      type: "select",
      span: 4,
      options: sleeves.map((x) => ({ value: x.id, label: x.code })),
      defaultValue: want.sleeve ?? "",
    },
    {
      name: "vendor_id",
      section: "What to order",
      label: "Vendor",
      type: "select",
      span: 4,
      options: vendorOptions,
    },
    {
      name: "qty",
      required: true,
      section: "What to order",
      label: "Quantity",
      type: "number",
      span: 4,
      placeholder: "15000",
      defaultValue: Number(want.qty) > 0 ? Number(want.qty) : "",
    },
    {
      name: "unit_cost",
      section: "Price and delivery",
      label: "Price per sleeve (₹, before GST)",
      type: "number",
      span: 4,
      placeholder: "0",
    },
    {
      name: "expected_at",
      section: "Price and delivery",
      label: "Expected on",
      type: "date",
      span: 4,
    },
    {
      name: "note",
      section: "Price and delivery",
      label: "Note",
      span: 4,
      placeholder: "Quote or reference number",
    },
  ];
  const qty = (id: string) => stock?.find((s) => s.sleeve_id === id)?.qty ?? 0;

  const moveFields: FieldDef[] = [
    {
      name: "kind",
      label: "What happened",
      type: "select",
      span: 4,
      options: [
        { value: "received", label: "Opening stock, no purchase order (adds)" },
        { value: "wasted", label: "Wasted at the factory (removes)" },
        { value: "adjust", label: "Correction after a count (+ or −)" },
      ],
    },
    {
      name: "qty",
      required: true,
      label: "Quantity",
      type: "number",
      span: 3,
      placeholder: "15000",
    },
    {
      name: "vendor_id",
      label: "Vendor (if received)",
      type: "select",
      span: 5,
      options: [
        { value: "", label: "Not recorded" },
        ...(vendors ?? []).map((v) => ({ value: v.id, label: v.name })),
      ],
    },
    {
      name: "note",
      label: "Note",
      span: 12,
      placeholder: "Invoice number, reason for the correction…",
    },
  ];

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Sleeves"
        description="The printed wrap around each can. Add a sleeve, order it, then mark the order done to put it in stock. Completing a can order takes one sleeve per can."
      />
      {error ? (
        <p
          role="alert"
          className="card border-danger px-4 py-3 text-sm text-danger"
        >
          Sleeves could not be loaded: {error.message}
        </p>
      ) : (
        <>
          <section className="card">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="flex items-center gap-2.5 text-sm font-medium">
                <span className="steps-dot" aria-hidden>
                  1
                </span>
                <span>
                  <span className="sr-only">Step 1: </span>
                  Add a sleeve
                </span>
              </h2>
            </div>
            <div className="p-4 sm:p-5">
              <p className="mb-3 text-[13px] text-muted">
                One sleeve for each flavour. Do this once; then you can order it
                in step 2.
              </p>
              {canEdit ? (
                <MasterForm
                  kind="sleeves"
                  row={null}
                  fields={FIELDS}
                  noun="sleeve"
                />
              ) : (
                <p className="text-sm text-muted">You have view access only.</p>
              )}
            </div>
          </section>

          <section id="new-order" className="card mt-6 scroll-mt-20">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="flex items-center gap-2.5 text-sm font-medium">
                <span className="steps-dot" aria-hidden>
                  2
                </span>
                <span>
                  <span className="sr-only">Step 2: </span>
                  Order sleeves
                </span>
              </h2>
            </div>
            <div className="p-4 sm:p-5">
              {sleeves.length === 0 ? (
                <p className="text-sm text-muted">
                  Add a sleeve in step 1 first. Then you can raise a purchase
                  order for it here.
                </p>
              ) : canEdit ? (
                <>
                  <p className="mb-3 text-[13px] text-muted">
                    Raise a purchase order with the printer. Nothing enters
                    stock yet.
                  </p>
                  <ActionForm
                    action={createSleeveOrder}
                    fields={orderFields}
                    submit="Raise purchase order"
                    saved="Purchase order raised."
                    resetOnSave
                  />
                </>
              ) : (
                <p className="text-sm text-muted">You have view access only.</p>
              )}
            </div>
          </section>

          <section className="card mt-6">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="flex items-center gap-2.5 text-sm font-medium">
                <span className="steps-dot" aria-hidden>
                  3
                </span>
                <span>
                  <span className="sr-only">Step 3: </span>
                  Purchase orders{" "}
                  <span className="font-normal text-muted">
                    · {orders.length}
                  </span>
                </span>
              </h2>
            </div>
            {orders.length > 0 && (
              <p className="border-b border-line px-4 py-2.5 text-[13px] text-muted sm:px-5">
                Mark an order done when the sleeves arrive. They enter stock
                then.
              </p>
            )}
            {orders.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No purchase orders yet. Raise one in step 2.
              </p>
            ) : (
              <ul>
                {orders.map((o) => {
                  const open =
                    o.status === "open" || o.status === "in_progress";
                  return (
                    <li
                      key={o.id}
                      id={`order-${o.id}`}
                      className="scroll-mt-20 border-b border-line px-4 py-3 last:border-0 sm:px-5"
                    >
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm">
                            <span className="font-mono font-medium">
                              {o.code}
                            </span>{" "}
                            · {codeOf(o.sleeve_id)}
                          </p>
                          <p className="truncate text-[13px] text-muted">
                            {(o.status === "completed"
                              ? (o.qty_received ?? o.qty)
                              : o.qty
                            ).toLocaleString("en-IN")}{" "}
                            sleeves
                            {Number(o.unit_cost) > 0 &&
                              ` · ${inrExact(Number(o.unit_cost))} each`}
                            {o.vendor?.name && ` · ${o.vendor.name}`}
                            {" · "}
                            {o.status === "completed"
                              ? `completed ${fmtDay(o.completed_at)}`
                              : `ordered ${fmtDay(o.ordered_at)}`}
                            {open &&
                              o.expected_at &&
                              ` · expected ${fmtDay(o.expected_at)}`}
                          </p>
                        </div>
                        <span className={PO_STATUS[o.status]?.badge}>
                          {PO_STATUS[o.status]?.label ?? o.status}
                        </span>
                      </div>
                      {canEdit && open && (
                        <div className="mt-3 flex flex-wrap items-end gap-3">
                          {o.status === "open" && (
                            <ActionButton
                              action={moveSleeveOrder.bind(
                                null,
                                o.id,
                                "in_progress",
                              )}
                              done="Purchase order is in progress."
                              className="btn btn-sm"
                            >
                              Mark in progress
                            </ActionButton>
                          )}
                          <details className="min-w-0 flex-1 basis-72">
                            <summary className="btn btn-sm btn-primary w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                              Mark done
                            </summary>
                            <div className="mt-3 rounded-md border border-line bg-bg p-3">
                              <ActionForm
                                action={completeSleeveOrder.bind(null, o.id)}
                                fields={[
                                  {
                                    name: "qty_received",
                                    label: "Sleeves counted",
                                    type: "number",
                                    span: 6,
                                    defaultValue: o.qty,
                                  },
                                  {
                                    name: "completed_at",
                                    label: "Arrived on",
                                    type: "date",
                                    span: 6,
                                    defaultValue: todayIST(),
                                  },
                                ]}
                                submit="Add to sleeve stock"
                                saved="Purchase order completed. Sleeve stock updated."
                              />
                            </div>
                          </details>
                          <ActionButton
                            action={moveSleeveOrder.bind(
                              null,
                              o.id,
                              "cancelled",
                            )}
                            done="Purchase order cancelled."
                            confirm="Cancel this purchase order?"
                            className="btn btn-sm btn-danger"
                          >
                            Cancel
                          </ActionButton>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card mt-6">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="flex items-center gap-2.5 text-sm font-medium">
                <span className="steps-dot" aria-hidden>
                  4
                </span>
                <span>
                  <span className="sr-only">Step 4: </span>
                  Sleeve stock{" "}
                  <span className="font-normal text-muted">
                    · {sleeves.length}
                  </span>
                </span>
              </h2>
            </div>
            {sleeves.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No sleeves yet. Add one in step 1, then link it on the item.
              </p>
            ) : (
              <ul>
                {sleeves.map((s) => {
                  const have = qty(s.id);
                  const used = (products ?? [])
                    .filter((p) => p.sleeve_id === s.id)
                    .map((p) => p.name);
                  const history = (moves ?? [])
                    .filter((m) => m.sleeve_id === s.id)
                    .slice(0, 8);
                  return (
                    <li
                      key={s.id}
                      className="border-b border-line last:border-0"
                    >
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-sm font-medium">
                              {s.code}
                            </p>
                            <p className="truncate text-[13px] text-muted">
                              {s.description || "No description"} ·{" "}
                              {used.length
                                ? `on ${used.join(", ")}`
                                : "not linked to an item"}
                            </p>
                          </div>
                          {have <= s.low_at ? (
                            <span className="badge badge-warn">
                              {have.toLocaleString("en-IN")} · low
                            </span>
                          ) : (
                            <span className="font-mono text-sm tabular-nums">
                              {have.toLocaleString("en-IN")}
                            </span>
                          )}
                        </summary>
                        <div className="space-y-6 border-t border-line bg-bg px-4 py-4 sm:px-5">
                          <div>
                            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                              Record a change in stock
                            </h3>
                            <ActionForm
                              action={addSleeveMovement}
                              fields={moveFields}
                              submit="Record"
                              saved="Sleeve stock updated."
                              resetOnSave
                            >
                              <input
                                type="hidden"
                                name="sleeve_id"
                                value={s.id}
                              />
                            </ActionForm>
                          </div>
                          <div>
                            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                              Latest changes
                            </h3>
                            {history.length === 0 ? (
                              <p className="text-[13px] text-muted">
                                Nothing recorded yet.
                              </p>
                            ) : (
                              <ul className="card divide-y divide-line">
                                {history.map((m) => (
                                  <li
                                    key={m.id}
                                    className="flex items-baseline gap-3 px-3 py-2 text-[13px]"
                                  >
                                    <span
                                      className={`w-20 shrink-0 text-right font-mono tabular-nums ${m.qty > 0 ? "text-success" : ""}`}
                                    >
                                      {m.qty > 0 ? "+" : "−"}
                                      {Math.abs(m.qty).toLocaleString("en-IN")}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate">
                                      {KIND[m.kind] ?? m.kind}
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
                            )}
                          </div>
                          <div>
                            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                              Details
                            </h3>
                            <MasterForm
                              kind="sleeves"
                              row={s}
                              fields={FIELDS}
                              noun="sleeve"
                            />
                          </div>
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
