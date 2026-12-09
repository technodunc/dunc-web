import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { getThresholds } from "@/lib/admin/settings";
import { CLASS_BADGE, CLASS_LABEL, LOT_STATUS, cans, classify, daysBetween, fmtDay, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lots" };

type Line = {
  id: string;
  cans_ordered: number;
  cans_received: number;
  cans_left: number;
  mfg_date: string | null;
  expiry_date: string | null;
  sampling_only: boolean;
  product: { name: string; color_bg: string } | null;
  batch: { code: string } | null;
};
type Lot = {
  id: string;
  code: string;
  kind: "purchase" | "return";
  status: string;
  ordered_at: string;
  received_at: string | null;
  warehouse: { name: string } | null;
  vendor: { name: string } | null;
  customer: { name: string } | null;
  lot_items: Line[];
};

export default async function Lots() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data, error }, t] = await Promise.all([
    supabase
      .from("lots")
      .select(
        "id, code, kind, status, ordered_at, received_at, warehouse:warehouses(name), vendor:expense_vendors(name), customer:customers(name), lot_items(id, cans_ordered, cans_received, cans_left, mfg_date, expiry_date, sampling_only, product:products(name, color_bg), batch:batches(code))",
      )
      .order("created_at", { ascending: false })
      .limit(300),
    getThresholds(),
  ]);
  const lots = (data ?? []) as unknown as Lot[];
  const today = todayIST();

  // Everything on the shelf, first to ship at the top.
  const shelf = lots
    .filter((l) => l.status === "received")
    .flatMap((l) => l.lot_items.filter((i) => i.cans_left > 0).map((i) => ({ ...i, lot: l })))
    .sort((a, b) => (a.expiry_date ?? "").localeCompare(b.expiry_date ?? "") || (a.mfg_date ?? "").localeCompare(b.mfg_date ?? ""));
  const total = shelf.reduce((n, i) => n + i.cans_left, 0);
  const newHref = adminHref(base, "/inventory/lots/new");

  return (
    <>
      <PageHeader title="Lots" description="A lot is one order from the manufacturer. Stock is listed in the order it must ship: earliest best-before date first.">
        <Link href={adminHref(base, "/inventory/lots/return")} className="btn">
          Receive a return
        </Link>
        <Link href={newHref} className="btn btn-primary">
          <Plus size={16} aria-hidden />
          New lot
        </Link>
      </PageHeader>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Lots could not be loaded: {error.message}
        </p>
      ) : lots.length === 0 ? (
        <Empty
          title="No lots yet"
          body="Record the cans you have today as your first lot: choose the flavours and boxes, then receive it with the batch ID and manufacturing date printed on the cans."
          action={{ href: newHref, label: "New lot" }}
        />
      ) : (
        <>
          <section className="card overflow-hidden">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              Stock on hand <span className="font-normal text-muted">· {cans(total)} cans · first to ship at the top</span>
            </h2>
            {shelf.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">Nothing on the shelf. Receive a lot to add stock.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-line bg-raised text-xs text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-medium">Flavour</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Batch</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Made</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Best before</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Cans left</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shelf.map((i) => {
                      const cls = classify({ ...i, received_at: i.lot.received_at }, t, today);
                      const left = i.expiry_date ? daysBetween(today, i.expiry_date) : 0;
                      return (
                        <tr key={i.id} className="relative border-b border-line last:border-0 hover:bg-raised">
                          <td className="px-4 py-2.5">
                            <span className="flex items-center gap-2">
                              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-line" style={{ background: i.product?.color_bg }} />
                              <Link href={adminHref(base, `/inventory/lots/${i.lot.id}`)} className="font-medium after:absolute after:inset-0 after:content-['']">
                                {i.product?.name}
                              </Link>
                              <span className="font-mono text-xs text-muted">{i.lot.code}</span>
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[13px]">{i.batch?.code ?? "–"}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-[13px] text-muted">{fmtDay(i.mfg_date)}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-[13px]">
                            {fmtDay(i.expiry_date)} <span className="text-muted">· {left > 0 ? `${left} days` : "past"}</span>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className={CLASS_BADGE[cls]}>{i.sampling_only && cls === "sampling" ? "Returned · sampling" : CLASS_LABEL[cls]}</span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-[13px] tabular-nums">{cans(i.cans_left)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card mt-6">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All lots <span className="font-normal text-muted">· {lots.length}</span>
            </h2>
            <ul>
              {lots.map((l) => {
                const ordered = l.lot_items.reduce((n, i) => n + i.cans_ordered, 0);
                const received = l.lot_items.reduce((n, i) => n + i.cans_received, 0);
                const left = l.lot_items.reduce((n, i) => n + i.cans_left, 0);
                const st = LOT_STATUS[l.status];
                return (
                  <li key={l.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-3 last:border-0 hover:bg-raised sm:px-5">
                    <div className="min-w-0 flex-1">
                      <Link href={adminHref(base, `/inventory/lots/${l.id}`)} className="font-mono text-sm font-medium after:absolute after:inset-0 after:content-['']">
                        {l.code}
                      </Link>
                      <p className="truncate text-[13px] text-muted">
                        {l.kind === "return" ? `Return from ${l.customer?.name ?? "a customer"}` : l.lot_items.map((i) => i.product?.name).join(", ")}
                        {" · "}
                        {l.warehouse?.name}
                      </p>
                    </div>
                    <p className="text-xs text-muted">
                      {l.status === "received"
                        ? `${cans(left)} of ${cans(received)} cans left · received ${fmtDay(l.received_at)}`
                        : `${cans(ordered)} cans · ordered ${fmtDay(l.ordered_at)}`}
                    </p>
                    <span className={st?.badge}>{l.kind === "return" ? "Return" : st?.label}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
