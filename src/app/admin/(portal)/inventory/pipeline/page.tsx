import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { loadPipeline } from "@/lib/admin/pipeline";
import { cans } from "@/lib/admin/stock";

export const metadata: Metadata = { title: "Pipeline" };

const PERIODS = [30, 90, 365];
const uuid = /^[0-9a-f-]{36}$/;

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const base = await adminBase();
  const q = await searchParams;
  const product = q.product && uuid.test(q.product) ? q.product : undefined;
  const batch = q.batch && uuid.test(q.batch) ? q.batch : undefined;
  const days = PERIODS.includes(Number(q.days)) ? Number(q.days) : 30;
  const data = await loadPipeline({ product, batch, days });
  const top = Math.max(1, ...data.funnel.map((f) => f.cans));
  const empty = data.columns.every((c) => c.cards.length === 0);

  return (
    <>
      <PageHeader title="Pipeline" description="Where every can is right now, from the order to the manufacturer through to delivery." />

      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="f-product" className="field-label">Flavour</label>
          <select id="f-product" name="product" defaultValue={product ?? ""} className="input min-w-40">
            <option value="">All flavours</option>
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-batch" className="field-label">Batch</label>
          <select id="f-batch" name="batch" defaultValue={batch ?? ""} className="input min-w-36">
            <option value="">All batches</option>
            {data.batches.map((b) => (
              <option key={b.id} value={b.id}>{b.code}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-days" className="field-label">Period</label>
          <select id="f-days" name="days" defaultValue={days} className="input">
            {PERIODS.map((d) => (
              <option key={d} value={d}>Last {d} days</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn">Apply</button>
        {(product || batch || days !== 30) && (
          <Link href={adminHref(base, "/inventory/pipeline")} className="btn btn-ghost">Clear</Link>
        )}
      </form>
      {batch && <p className="mb-4 text-xs text-muted">The batch filter applies to stock columns. Shipped and Delivered show all batches.</p>}

      {data.error && (
        <p role="alert" className="card mb-4 border-danger px-4 py-3 text-sm text-danger">
          The pipeline could not be loaded: {data.error}
        </p>
      )}

      <section className="card p-4 sm:p-5" aria-labelledby="flow-h">
        <h2 id="flow-h" className="text-sm font-medium">
          Flow of cans <span className="font-normal text-muted">· last {days} days</span>
        </h2>
        <dl className="mt-4 grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-1">
          {data.funnel.map((f) => (
            <div key={f.label} className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-3 text-[13px]">
              <dt className="text-muted">{f.label}</dt>
              <dd aria-hidden className="h-2 overflow-hidden rounded-full bg-raised">
                <span className="block h-full rounded-full bg-fg" style={{ width: `${(f.cans / top) * 100}%`, opacity: f.cans ? 0.85 : 0 }} />
              </dd>
              <dd className="text-right font-mono tabular-nums">{cans(f.cans)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {empty ? (
        <div className="card mt-6 px-6 py-14 text-center">
          <p className="font-medium">Nothing in the pipeline yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Place your first lot and receive it. Cans then move across this board as lots arrive and orders ship.
          </p>
          <Link href={adminHref(base, "/purchases/orders/new")} className="btn btn-primary mt-5">New purchase order</Link>
        </div>
      ) : (
        <div className="-mx-4 mt-6 overflow-x-auto px-4 pb-2 md:-mx-8 md:px-8">
          <ol className="flex min-w-max gap-3">
            {data.columns.map((c) => (
              <li key={c.key} className="flex w-64 shrink-0 flex-col">
                <div className="mb-2 px-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-medium">{c.title}</h2>
                    <span className={`font-mono text-sm tabular-nums ${c.cans && c.tone === "danger" ? "text-danger" : c.cans && c.tone === "warn" ? "text-warn" : ""}`}>
                      {cans(c.cans)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">{c.hint}</p>
                </div>
                <ul className="flex max-h-[28rem] flex-1 flex-col gap-2 overflow-y-auto rounded-lg border border-line bg-raised p-2">
                  {c.cards.length === 0 ? (
                    <li className="px-2 py-6 text-center text-xs text-muted">Nothing here</li>
                  ) : (
                    c.cards.map((card) => (
                      <li key={card.id}>
                        <Link href={adminHref(base, card.href)} className="card block px-3 py-2.5 transition-colors hover:border-fg">
                          <span className="flex items-center gap-2">
                            {card.color && <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-line" style={{ background: card.color }} />}
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{card.title}</span>
                            <span className="font-mono text-[13px] tabular-nums">{cans(card.cans)}</span>
                          </span>
                          <span className="mt-1 block truncate text-xs text-muted">{card.sub}</span>
                        </Link>
                      </li>
                    ))
                  )}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
