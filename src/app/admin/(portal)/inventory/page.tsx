import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/admin/ui";
import { adminBase, adminHref, requireAccess } from "@/lib/admin/auth";
import { getThresholds } from "@/lib/admin/settings";
import { CLASS_BADGE, CLASS_LABEL, type StockClass, cans, classify, daysBetween, fmtDay, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Stock" };

type Line = {
  id: string;
  cans_left: number;
  mfg_date: string | null;
  expiry_date: string | null;
  sampling_only: boolean;
  product: { id: string; name: string; color_bg: string } | null;
  batch: { code: string } | null;
  lot: { id: string; code: string; received_at: string | null; warehouse: { name: string } | null };
};

// What DUNC holds right now. A purchase order appears here only after it is
// marked done; cans leave when an order is confirmed.
export default async function Stock() {
  await requireAccess("inventory");
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data, error }, t] = await Promise.all([
    supabase
      .from("lot_items")
      .select(
        "id, cans_left, mfg_date, expiry_date, sampling_only, product:items(id, name, color_bg), batch:batches(code), lot:lots!inner(id, code, status, received_at, warehouse:warehouses(name))",
      )
      .gt("cans_left", 0)
      .eq("lot.status", "received")
      .limit(1000),
    getThresholds(),
  ]);
  const today = todayIST();
  // First to ship at the top: earliest best-before date.
  const shelf = ((data ?? []) as unknown as Line[])
    .map((i) => ({ ...i, cls: classify({ ...i, received_at: i.lot.received_at }, t, today) }))
    .sort((a, b) => (a.expiry_date ?? "").localeCompare(b.expiry_date ?? "") || (a.mfg_date ?? "").localeCompare(b.mfg_date ?? ""));
  const sum = (rows: typeof shelf) => rows.reduce((n, i) => n + i.cans_left, 0);
  const by = (cls: StockClass[]) => sum(shelf.filter((i) => cls.includes(i.cls)));
  const total = sum(shelf);

  const flavours = [...new Map(shelf.map((i) => [i.product?.id, i.product])).values()].filter(Boolean).map((p) => {
    const rows = shelf.filter((i) => i.product?.id === p!.id);
    return { ...p!, sellable: sum(rows.filter((i) => i.cls === "fresh" || i.cls === "ageing")), other: sum(rows.filter((i) => i.cls === "sampling" || i.cls === "expired")) };
  });
  const places = [...new Set(shelf.map((i) => i.lot.warehouse?.name ?? "No warehouse"))].map((name) => ({
    name,
    cans: sum(shelf.filter((i) => (i.lot.warehouse?.name ?? "No warehouse") === name)),
  }));

  const tiles = [
    { label: "Can be sold", value: by(["fresh", "ageing"]), note: "Open to the shop and to orders" },
    { label: "Sampling only", value: by(["sampling"]), note: `Returned, or under ${t.min_sale_days} days to best before` },
    { label: "Expired", value: by(["expired"]), note: "Write these off" },
    { label: "All cans held", value: total, note: `${shelf.length} stock ${shelf.length === 1 ? "line" : "lines"}` },
  ];

  return (
    <>
      <PageHeader title="Stock" description="The cans DUNC holds today. A purchase order adds to this list only when it is marked done." />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Stock could not be loaded: {error.message}
        </p>
      ) : shelf.length === 0 ? (
        <Empty
          title="No stock yet"
          body="Stock appears here when a purchase order for cans is marked done."
          steps={["Raise a purchase order for cans.", "When the cans arrive, open the order and enter the batch ID and manufacturing date.", "Mark the order done. The cans show here."]}
          action={{ href: adminHref(base, "/purchases"), label: "Open purchase orders" }}
        />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((x) => (
              <div key={x.label} className="card p-4">
                <dt className="text-[13px] text-muted">{x.label}</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums">{cans(x.value)}</dd>
                <dd className="mt-1 text-xs text-muted">{x.note}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="card">
              <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">By flavour</h2>
              <ul>
                {flavours.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-sm last:border-0 sm:px-5">
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-line" style={{ background: f.color_bg }} />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    {f.other > 0 && <span className="text-xs text-muted">+{cans(f.other)} not for sale</span>}
                    <span className="font-mono text-[13px] tabular-nums">{cans(f.sellable)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="card">
              <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">By warehouse</h2>
              <ul>
                {places.map((w) => (
                  <li key={w.name} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-sm last:border-0 sm:px-5">
                    <span className="min-w-0 flex-1 truncate">{w.name}</span>
                    <span className="font-mono text-[13px] tabular-nums">{cans(w.cans)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="card mt-6 overflow-hidden">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              Every stock line <span className="font-normal text-muted">· {cans(total)} cans · first to ship at the top</span>
            </h2>
            {shelf.length === 0 ? (
              null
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
                      const cls = i.cls;
                      const left = i.expiry_date ? daysBetween(today, i.expiry_date) : 0;
                      return (
                        <tr key={i.id} className="relative border-b border-line last:border-0 hover:bg-raised">
                          <td className="px-4 py-2.5">
                            <span className="flex items-center gap-2">
                              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-line" style={{ background: i.product?.color_bg }} />
                              <Link href={adminHref(base, `/purchases/orders/${i.lot.id}`)} className="font-medium after:absolute after:inset-0 after:content-['']">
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
        </>
      )}
    </>
  );
}
