import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, FilePlus2, HandCoins, Handshake, PackagePlus, ReceiptText, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SalesLine } from "@/components/admin/Charts";
import { ReorderAlerts } from "@/components/admin/ReorderAlerts";
import { PageHeader, fmtDateTime, inr } from "@/components/admin/ui";
import { adminBase, adminHref, requireAccess } from "@/lib/admin/auth";
import { type Kpi, PAID_CHANNELS, RANGES, loadDashboard } from "@/lib/admin/dashboard";
import { reorderSuggestions } from "@/lib/admin/reorder";
import { CHANNELS } from "@/lib/admin/sales";
import { cans, fmtDay } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

const uuid = /^[0-9a-f-]{36}$/;
const RANGE_LABEL: Record<number, string> = { 7: "Last 7 days", 30: "Last 30 days", 90: "Last 90 days", 365: "Last 12 months" };

/** "+12%" against the period before. Nothing to compare with shows a dash. */
function Change({ k, goodWhenUp = true }: { k: Kpi; goodWhenUp?: boolean }) {
  if (k.before === 0) return <span className="text-xs text-muted">{k.now === 0 ? "No change" : "Nothing in the period before"}</span>;
  const pct = Math.round(((k.now - k.before) / Math.abs(k.before)) * 100);
  const up = pct > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const tone = pct === 0 ? "text-muted" : up === goodWhenUp ? "text-success" : "text-danger";
  return (
    <span className={`flex items-center gap-0.5 text-xs ${tone}`}>
      {pct !== 0 && <Icon size={13} aria-hidden />}
      {pct > 0 ? "+" : ""}
      {pct}% <span className="text-muted">vs the period before</span>
    </span>
  );
}

// The whole business on one screen: money for the chosen period, stock held
// today, what expires soon, what is waiting for someone, and what just happened.
export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAccess("dashboard");
  const base = await adminBase();
  const q = await searchParams;
  const days = RANGES.includes(Number(q.days) as (typeof RANGES)[number]) ? Number(q.days) : 30;
  const warehouse = q.warehouse && uuid.test(q.warehouse) ? q.warehouse : undefined;
  const channel = q.channel && PAID_CHANNELS.includes(q.channel) ? q.channel : undefined;
  const item = q.item && uuid.test(q.item) ? q.item : undefined;
  const filtered = !!(warehouse || channel || item || days !== 30);

  const supabase = await createClient();
  const [d, suggestions] = await Promise.all([loadDashboard(supabase, { days, warehouse, channel, item }), reorderSuggestions(supabase)]);
  const { kpis, inventory, expiry, tasks } = d;
  const href = (path: string) => adminHref(base, path);

  // First-run list: what to add, in order, before the portal is useful.
  const count = { count: "exact" as const, head: true };
  const [nWarehouses, nItems, nVendors, nSleeves, nLots, nOrders] = (
    await Promise.all(
      (["warehouses", "items", "vendors", "sleeves", "lots", "orders"] as const).map((t) => supabase.from(t).select("id", count)),
    )
  ).map((r) => r.count ?? 0);
  const setup = [
    { done: nWarehouses > 0, label: "Add a warehouse", note: "Where cans arrive and ship from.", to: "/distribution" },
    { done: nItems > 0, label: "Add your items", note: "One item for each flavour.", to: "/items/new" },
    { done: nVendors > 0, label: "Add your vendors", note: "The manufacturer and the sleeve printer.", to: "/purchases/vendors" },
    { done: nSleeves > 0, label: "Add and order sleeves", note: "One sleeve is used for each can.", to: "/purchases/sleeves" },
    { done: nLots > 0, label: "Raise a purchase order for cans", note: "Mark it done when the cans arrive.", to: "/purchases/orders/new" },
    { done: nOrders > 0, label: "Enter your first sales order", note: "Add the customer first.", to: "/sales/orders/new" },
  ];
  const setupLeft = setup.filter((x) => !x.done).length;
  const setupNext = setup.findIndex((x) => !x.done);
  const can = admin.access;

  const cards = [
    { label: "Total sales", value: inr(Math.round(kpis.sales.now)), k: kpis.sales, note: "Confirmed orders, GST included" },
    { label: "Purchases", value: inr(Math.round(kpis.purchases.now)), k: kpis.purchases, note: "Purchase orders raised, before GST", neutral: true },
    { label: "Expenses", value: inr(Math.round(kpis.spent.now)), k: kpis.spent, note: "Money out, all locations", down: true },
    {
      label: "Gross profit",
      value: kpis.costKnown ? inr(Math.round(kpis.profit.now)) : "–",
      k: kpis.profit,
      note: kpis.costKnown ? "Sales before GST minus the cost of the cans sold" : "Add the price per can on purchase orders",
      hide: !kpis.costKnown,
    },
    { label: "Total orders", value: kpis.orders.now.toLocaleString("en-IN"), k: kpis.orders, note: "Confirmed in this period" },
  ];

  const topWarehouse = Math.max(1, ...inventory.byWarehouse.map((w) => w.cans));
  const todo = [
    { n: tasks.toConfirm, label: "Orders to confirm", path: "/sales?status=pending" },
    { n: tasks.toDispatch, label: "Orders to dispatch", path: "/distribution/dispatches" },
    { n: tasks.unpaid, label: "Orders with payment due", path: "/sales/invoices" },
    { n: tasks.openPurchases, label: "Purchase orders not completed", path: "/purchases" },
    { n: tasks.reviews, label: "Reviews to approve", path: "/store/reviews", show: can.store.view },
    { n: tasks.alerts, label: "Unread alerts", path: "/notifications" },
  ].filter((t) => t.n > 0 && t.show !== false);

  const actions = [
    { label: "Create sales order", path: "/sales/orders/new", icon: ReceiptText, ok: can.sales.edit },
    { label: "Create purchase order", path: "/purchases/orders/new", icon: PackagePlus, ok: can.purchases.edit },
    { label: "Create invoice", path: "/sales/invoices", icon: FilePlus2, ok: can.sales.edit },
    { label: "Record payment", path: "/sales?status=confirmed", icon: HandCoins, ok: can.sales.edit },
    { label: "Add customer", path: "/sales/customers", icon: UserPlus, ok: can.sales.edit },
    { label: "Add vendor", path: "/purchases/vendors", icon: Handshake, ok: can.purchases.edit },
  ].filter((a) => a.ok);

  return (
    <>
      <PageHeader title={admin.firstName ? `Hello, ${admin.firstName}` : "Dashboard"} description={`${fmtDay(d.start)} to ${fmtDay(d.today)}`} />

      {setupLeft > 0 && (
        <section className="card mb-6 p-4 sm:p-5" aria-labelledby="setup-h">
          <h2 id="setup-h" className="text-sm font-medium">
            Set up DUNC <span className="font-normal text-muted">· {setup.length - setupLeft} of {setup.length} done</span>
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">Do these steps in order. Each step is ticked when it is done.</p>
          <ol className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {setup.map((x, i) => (
              <li key={x.label} className="flex items-start gap-3">
                <span className={`steps-dot mt-0.5 ${x.done ? "border-success! bg-success-soft text-success" : i === setupNext ? "border-fg! bg-fg text-bg" : "text-muted"}`} aria-hidden>
                  {x.done ? <Check size={12} /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="sr-only">{x.done ? "Done: " : `Step ${i + 1}: `}</span>
                  {x.done ? (
                    <span className="text-sm text-muted">{x.label}</span>
                  ) : (
                    <Link href={href(x.to)} className="text-sm font-medium underline-offset-2 hover:underline">
                      {x.label}
                    </Link>
                  )}
                  <span className="block text-[13px] text-muted">{x.note}</span>
                </span>
                {i === setupNext && (
                  <Link href={href(x.to)} className="btn btn-primary btn-sm shrink-0">
                    Start
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="f-days" className="field-label">Date range</label>
          <select id="f-days" name="days" defaultValue={days} className="input">
            {RANGES.map((r) => (
              <option key={r} value={r}>{RANGE_LABEL[r]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-warehouse" className="field-label">Location</label>
          <select id="f-warehouse" name="warehouse" defaultValue={warehouse ?? ""} className="input min-w-36">
            <option value="">All locations</option>
            {d.warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-channel" className="field-label">Channel</label>
          <select id="f-channel" name="channel" defaultValue={channel ?? ""} className="input min-w-36">
            <option value="">All channels</option>
            {PAID_CHANNELS.map((c) => (
              <option key={c} value={c}>{CHANNELS[c]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-item" className="field-label">Item</label>
          <select id="f-item" name="item" defaultValue={item ?? ""} className="input min-w-36">
            <option value="">All items</option>
            {d.items.map((i) => (
              <option key={i.id} value={i.id}>{i.name}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn">Apply</button>
        {filtered && <Link href={href("/")} className="btn btn-ghost">Clear</Link>}
      </form>

      {d.error && (
        <p role="alert" className="card mb-5 border-danger px-4 py-3 text-sm text-danger">
          Some figures could not be loaded: {d.error.message}
        </p>
      )}

      <ReorderAlerts suggestions={suggestions} base={base} canEdit={can.purchases.edit} />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="card p-4 last:col-span-2 lg:last:col-span-1">
            <dt className="text-[13px] text-muted">{c.label}</dt>
            <dd className="mt-2 font-mono text-2xl font-medium tabular-nums tracking-tight">{c.value}</dd>
            <dd className="mt-1">{c.hide ? null : c.neutral ? <NeutralChange k={c.k} /> : <Change k={c.k} goodWhenUp={!c.down} />}</dd>
            <dd className="mt-1 text-xs text-muted">{c.note}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <SalesLine className="lg:col-span-2" data={d.series} note={`${RANGE_LABEL[days]}${days > 90 ? ", by month" : ", by day"}. Confirmed orders, GST included.`} />
        <section className="card flex flex-col lg:order-none" aria-labelledby="inv-h">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 id="inv-h" className="text-sm font-medium">Inventory</h2>
            <Link href={href("/inventory")} className="flex items-center gap-1 text-[13px] text-muted hover:text-fg">
              Open stock <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
          <dl className="grid grid-cols-3 border-b border-line text-center">
            <div className="px-2 py-3">
              <dt className="text-xs text-muted">Cans held</dt>
              <dd className="mt-1 font-mono text-lg tabular-nums">{cans(inventory.total)}</dd>
            </div>
            <div className="border-x border-line px-2 py-3">
              <dt className="text-xs text-muted">Low stock</dt>
              <dd className={`mt-1 font-mono text-lg tabular-nums ${inventory.low.length ? "text-warn" : ""}`}>{inventory.low.length}</dd>
            </div>
            <div className="px-2 py-3">
              <dt className="text-xs text-muted">Out of stock</dt>
              <dd className={`mt-1 font-mono text-lg tabular-nums ${inventory.out.length ? "text-danger" : ""}`}>{inventory.out.length}</dd>
            </div>
          </dl>
          {(inventory.low.length > 0 || inventory.out.length > 0) && (
            <p className="border-b border-line px-4 py-2.5 text-[13px] text-muted">
              {[...inventory.out.map((i) => `${i.name} (0)`), ...inventory.low.map((i) => `${i.name} (${cans(i.sellable)})`)].join(", ")}
            </p>
          )}
          <ul className="space-y-3 px-4 py-4">
            {inventory.byWarehouse.length === 0 && <li className="text-[13px] text-muted">No warehouse yet. Add one under Distribution.</li>}
            {inventory.byWarehouse.map((w) => (
              <li key={w.name}>
                <div className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="truncate">{w.name}</span>
                  <span className="font-mono tabular-nums">{cans(w.cans)}</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-raised" aria-hidden>
                  <div className="h-full rounded-full bg-[var(--viz-1)]" style={{ width: `${(w.cans / topWarehouse) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="card" aria-labelledby="exp-h">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 id="exp-h" className="text-sm font-medium">Batch and expiry</h2>
            <Link href={href("/batches")} className="flex items-center gap-1 text-[13px] text-muted hover:text-fg">
              Batches <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
          <dl>
            {[
              { label: "Best before within 60 days", v: expiry.in60, tone: expiry.in60.cans ? "text-warn" : "" },
              { label: "Best before within 30 days", v: expiry.in30, tone: expiry.in30.cans ? "text-danger" : "" },
              { label: "Expired, to write off", v: expiry.expired, tone: expiry.expired.cans ? "text-danger" : "" },
            ].map((r) => (
              <div key={r.label} className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
                <dt className="text-sm">
                  {r.label}
                  <span className="block text-xs text-muted">{r.v.batches} {r.v.batches === 1 ? "batch" : "batches"}</span>
                </dt>
                <dd className={`font-mono text-sm tabular-nums ${r.tone}`}>{cans(r.v.cans)} cans</dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 px-4 py-3">
              <dt className="text-sm">
                Reserved
                <span className="block text-xs text-muted">In confirmed orders, not dispatched yet</span>
              </dt>
              <dd className="font-mono text-sm tabular-nums">{cans(expiry.reserved)} cans</dd>
            </div>
          </dl>
        </section>

        <section className="card" aria-labelledby="todo-h">
          <h2 id="todo-h" className="border-b border-line px-4 py-3 text-sm font-medium">Pending tasks</h2>
          {todo.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">Nothing is waiting.</p>
          ) : (
            <ul>
              {todo.map((t) => (
                <li key={t.label} className="border-b border-line last:border-0">
                  <Link href={href(t.path)} className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-raised">
                    <span className="min-w-0 flex-1 truncate">{t.label}</span>
                    <span className="badge badge-warn font-mono tabular-nums">{t.n}</span>
                    <ArrowRight size={13} className="text-faint" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="act-h">
          <h2 id="act-h" className="border-b border-line px-4 py-3 text-sm font-medium">Recent activity</h2>
          {d.activity.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">Nothing has happened yet.</p>
          ) : (
            <ol className="px-4 py-3">
              {d.activity.map((a) => (
                <li key={a.key} className="relative border-l border-line pb-3 pl-4 last:pb-0">
                  <span aria-hidden className="absolute -left-[4.5px] top-1.5 h-2 w-2 rounded-full bg-line-strong" />
                  <Link href={href(a.href)} className="text-sm hover:underline">{a.title}</Link>
                  <p className="text-xs text-muted">{a.detail} · {fmtDateTime(a.at)}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {actions.length > 0 && (
        <section className="mt-4" aria-labelledby="quick-h">
          <h2 id="quick-h" className="mb-2 text-sm font-medium">Quick actions</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {actions.map(({ label, path, icon: Icon }) => (
              <li key={label}>
                <Link href={href(path)} className="card flex h-full items-center gap-2.5 px-3 py-3 text-[13px] font-medium transition-colors hover:bg-raised">
                  <Icon size={16} className="shrink-0 text-muted" aria-hidden />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Purchases going up or down is neither good nor bad, so no colour. */
function NeutralChange({ k }: { k: Kpi }) {
  if (k.before === 0) return <span className="text-xs text-muted">{k.now === 0 ? "No change" : "Nothing in the period before"}</span>;
  const pct = Math.round(((k.now - k.before) / Math.abs(k.before)) * 100);
  return (
    <span className="text-xs text-muted">
      {pct > 0 ? "+" : ""}
      {pct}% vs the period before
    </span>
  );
}
