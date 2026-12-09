import { ArrowDownLeft, ArrowRight, ArrowUpRight, MessageSquareText, Package, ShoppingBag, TriangleAlert, Warehouse } from "lucide-react";
import Link from "next/link";
import { CategoryDonut, InOutBars } from "@/components/admin/Charts";
import { PageHeader, fmtDate, inr } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { loadPipeline } from "@/lib/admin/pipeline";
import { type StatRow, byCategory, byMonth, lastMonths, monthKey } from "@/lib/admin/expense-stats";
import { createClient } from "@/lib/supabase/server";

// Overview: the few numbers worth a glance, and the two lists that need action.
export default async function Overview() {
  const admin = await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();

  // Money figures cover the last six months, counted in India time.
  const months = lastMonths(6);
  const since = `${months[0]}-01T00:00:00+05:30`;
  const thisMonth = months[months.length - 1];

  const [pipeline, { data: alerts }, { data: pending }, { data: ledger }, { data: orders }] = await Promise.all([
    loadPipeline(),
    supabase
      .from("notifications")
      .select("id, severity, title, body, link")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("reviews")
      .select("id, name, rating, body, created_at, products(name)")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("expenses")
      .select("direction, amount, paid_at, category:expense_categories(name, emoji)")
      .gte("paid_at", since)
      .limit(5000),
    supabase
      .from("orders")
      .select("total, paid_at:confirmed_at")
      .in("channel", ["website", "whatsapp", "b2b"])
      .in("status", ["confirmed", "dispatched", "delivered"])
      .gte("confirmed_at", since)
      .limit(5000),
  ]);

  const money = ((ledger ?? []) as unknown as StatRow[]).map((r) => ({ ...r, amount: Number(r.amount) }));
  const monthMoney = money.filter((r) => monthKey(r.paid_at) === thisMonth);
  const sum = (rows: StatRow[], d: StatRow["direction"]) =>
    rows.filter((r) => r.direction === d).reduce((n, r) => n + r.amount, 0);
  const monthOrders = (orders ?? []).filter((o) => o.paid_at && monthKey(o.paid_at) === thisMonth);
  const sales = monthOrders.reduce((n, o) => n + Number(o.total), 0);
  const moneyStats = [
    { label: "Sales", value: inr(Math.round(sales)), note: `${monthOrders.length} confirmed ${monthOrders.length === 1 ? "order" : "orders"}`, icon: ShoppingBag },
    { label: "Average order", value: monthOrders.length ? inr(Math.round(sales / monthOrders.length)) : "–", note: "per confirmed order", icon: Package },
    { label: "Money out", value: inr(Math.round(sum(monthMoney, "outgoing"))), note: "recorded in Expenses", icon: ArrowUpRight },
    { label: "Money in", value: inr(Math.round(sum(monthMoney, "incoming"))), note: "recorded in Expenses", icon: ArrowDownLeft },
  ];

  const lowAt = pipeline.thresholds.low_cans;
  const all = pipeline.products.map((p) => ({ ...p, ...(pipeline.byProduct[p.id] ?? { sellable: 0, sampling: 0, expired: 0 }) }));
  const published = all.filter((p) => p.status === "published");
  const low = published.filter((p) => p.sellable <= lowAt);
  const cans = all.reduce((n, p) => n + p.sellable, 0);
  const column = (key: string) => pipeline.columns.find((c) => c.key === key)?.cans ?? 0;
  const strip = pipeline.columns.filter((c) => c.key !== "delivered");
  const waiting = pending ?? [];

  const stats = [
    { label: "Published products", value: published.length, note: `${all.length - published.length} draft`, icon: Package },
    { label: "Cans to sell", value: cans.toLocaleString("en-IN"), note: column("push") ? `plus ${column("push").toLocaleString("en-IN")} for sampling` : "across all flavours", icon: Warehouse },
    { label: "Low on stock", value: low.length, note: low.length ? `at or under ${lowAt} cans` : "all stocked", icon: TriangleAlert, warn: low.length > 0 },
    { label: "Reviews waiting", value: waiting.length === 5 ? "5+" : waiting.length, note: "to approve or reject", icon: MessageSquareText, warn: waiting.length > 0 },
  ];

  return (
    <>
      <PageHeader
        title={admin.firstName ? `Hello, ${admin.firstName}` : "Overview"}
        description="Stock, alerts and money at a glance."
      />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, note, icon: Icon, warn }) => (
          <div key={label} className="card p-4">
            <dt className="flex items-center justify-between gap-2 text-[13px] text-muted">
              {label}
              <Icon size={15} className={warn ? "text-warn" : "text-faint"} aria-hidden />
            </dt>
            <dd className="mt-2 font-mono text-2xl font-medium tabular-nums tracking-tight">{value}</dd>
            <dd className="mt-0.5 text-xs text-muted">{note}</dd>
          </div>
        ))}
      </dl>

      {(alerts ?? []).length > 0 && (
        <section className="card mt-4" aria-labelledby="alerts-h">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 id="alerts-h" className="text-sm font-medium">Needs attention</h2>
            <Link href={adminHref(base, "/notifications")} className="flex items-center gap-1 text-[13px] text-muted hover:text-fg">
              All alerts <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
          <ul>
            {(alerts ?? []).map((n) => (
              <li key={n.id} className="relative flex items-start gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-raised">
                <span className={`badge mt-0.5 shrink-0 ${n.severity === "danger" ? "badge-danger" : n.severity === "warning" ? "badge-warn" : ""}`}>
                  {n.severity === "danger" ? "Act now" : n.severity === "warning" ? "Attention" : "Info"}
                </span>
                <div className="min-w-0">
                  <Link
                    href={adminHref(base, n.link && /^\/[a-z0-9/_-]*$/i.test(n.link) ? n.link : "/notifications")}
                    className="text-sm font-medium after:absolute after:inset-0 after:content-['']"
                  >
                    {n.title}
                  </Link>
                  {n.body && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{n.body}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-4" aria-labelledby="pipe-h">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id="pipe-h" className="text-sm font-medium">Pipeline <span className="font-normal text-muted">· cans</span></h2>
          <Link href={adminHref(base, "/inventory")} className="flex items-center gap-1 text-[13px] text-muted hover:text-fg">
            Open board <ArrowRight size={13} aria-hidden />
          </Link>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {strip.map((c) => (
            <div key={c.key} className="border-b border-r border-line px-4 py-3 last:border-r-0 lg:border-b-0">
              <dt className="truncate text-xs text-muted">{c.title}</dt>
              <dd className={`mt-1 font-mono text-lg tabular-nums ${c.cans && c.tone === "danger" ? "text-danger" : c.cans && c.tone === "warn" ? "text-warn" : ""}`}>
                {c.cans.toLocaleString("en-IN")}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <h2 className="mb-3 mt-8 text-sm font-medium">This month</h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {moneyStats.map(({ label, value, note, icon: Icon }) => (
          <div key={label} className="card p-4">
            <dt className="flex items-center justify-between gap-2 text-[13px] text-muted">
              {label}
              <Icon size={15} className="text-faint" aria-hidden />
            </dt>
            <dd className="mt-2 font-mono text-2xl font-medium tabular-nums tracking-tight">{value}</dd>
            <dd className="mt-0.5 text-xs text-muted">{note}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <InOutBars data={byMonth(money, months)} title="Money in and out" note="Last 6 months, from Expenses." />
        <CategoryDonut data={byCategory(money)} note="Money out over the last 6 months." />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-sm font-medium">Stock</h2>
            <Link href={adminHref(base, "/inventory/lots")} className="flex items-center gap-1 text-[13px] text-muted hover:text-fg">
              All stock <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
          {all.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">No products yet.</p>
          ) : (
            <ul>
              {all.map((p) => {
                const isLow = p.sellable <= lowAt;
                return (
                  <li key={p.id} className="border-b border-line last:border-0">
                    <Link
                      href={adminHref(base, `/inventory?product=${p.id}`)}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-raised"
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color_bg }} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {p.status === "draft" && <span className="badge">Draft</span>}
                      {p.sampling > 0 && <span className="badge badge-warn">{p.sampling.toLocaleString("en-IN")} sampling</span>}
                      <span className={`badge ${p.sellable === 0 ? "badge-danger" : isLow ? "badge-warn" : ""}`}>
                        {p.sellable === 0 ? "Out of stock" : `${p.sellable.toLocaleString("en-IN")} cans`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-sm font-medium">Reviews waiting</h2>
            <Link href={adminHref(base, "/d2c/reviews")} className="flex items-center gap-1 text-[13px] text-muted hover:text-fg">
              Review them <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
          {waiting.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">Nothing waiting. New reviews show up here.</p>
          ) : (
            <ul>
              {waiting.map((r) => {
                const product = r.products as unknown as { name: string } | null;
                return (
                  <li key={r.id} className="border-b border-line px-4 py-3 last:border-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate text-sm font-medium">
                        {r.name} <span className="font-normal text-muted">on {product?.name ?? "a product"}</span>
                      </p>
                      <span className="shrink-0 text-xs text-muted">{fmtDate(r.created_at)}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{r.body}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
