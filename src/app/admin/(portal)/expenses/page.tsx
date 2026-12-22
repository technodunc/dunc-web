import { ArrowDownLeft, ArrowUpRight, Paperclip, Plus, Scale, Store, Tags } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CategoryDonut, InOutBars, NetLine } from "@/components/admin/Charts";
import { ExpenseFilters } from "@/components/admin/ExpenseFilters";
import { Empty, PageHeader, fmtDateTime, inrExact } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { byCategory, byMonth, monthsCovering, runningNet } from "@/lib/admin/expense-stats";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Expenses" };

type Row = {
  id: string;
  name: string;
  direction: "outgoing" | "incoming";
  amount: number;
  party: string | null;
  paid_at: string;
  receipt_path: string | null;
  category: { name: string; emoji: string } | null;
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d{1,9}(\.\d{1,2})?$/;

export default async function Expenses({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const base = await adminBase();
  const sp = await searchParams;
  // Anything malformed in the address bar is ignored, not passed to the query.
  const f = {
    // Letters, digits and spaces only, so the text is safe inside the filter.
    q: one(sp.q).replace(/[^\p{L}\p{N} .&@-]/gu, "").slice(0, 60),
    type: ["outgoing", "incoming"].includes(one(sp.type)) ? one(sp.type) : "",
    category: /^([0-9a-f-]{36}|none)$/.test(one(sp.category)) ? one(sp.category) : "",
    min: MONEY.test(one(sp.min)) ? one(sp.min) : "",
    max: MONEY.test(one(sp.max)) ? one(sp.max) : "",
    from: DATE.test(one(sp.from)) ? one(sp.from) : "",
    to: DATE.test(one(sp.to)) ? one(sp.to) : "",
  };
  const filtered = Object.values(f).some(Boolean);

  const supabase = await createClient();
  let query = supabase
    .from("expenses")
    .select("id, name, direction, amount, party, paid_at, receipt_path, category:expense_categories(name, emoji)")
    .order("paid_at", { ascending: false })
    .limit(500);
  if (f.q) query = query.or(`name.ilike.%${f.q}%,party.ilike.%${f.q}%`);
  if (f.type) query = query.eq("direction", f.type);
  if (f.category === "none") query = query.is("category_id", null);
  else if (f.category) query = query.eq("category_id", f.category);
  if (f.min) query = query.gte("amount", Number(f.min));
  if (f.max) query = query.lte("amount", Number(f.max));
  if (f.from) query = query.gte("paid_at", `${f.from}T00:00:00+05:30`);
  if (f.to) query = query.lte("paid_at", `${f.to}T23:59:59.999+05:30`);

  const [{ data, error }, { data: categories }] = await Promise.all([
    query,
    supabase.from("expense_categories").select("id, name, emoji").order("name"),
  ]);
  const rows = ((data ?? []) as unknown as Row[]).map((r) => ({ ...r, amount: Number(r.amount) }));
  const moneyIn = rows.filter((r) => r.direction === "incoming").reduce((n, r) => n + r.amount, 0);
  const moneyOut = rows.filter((r) => r.direction === "outgoing").reduce((n, r) => n + r.amount, 0);
  const net = moneyIn - moneyOut;

  const href = adminHref(base, "/expenses");
  const newHref = adminHref(base, "/expenses/new");

  const amount = (r: Row) => (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[13px] tabular-nums ${
        r.direction === "incoming" ? "text-success" : "text-fg"
      }`}
    >
      {r.direction === "incoming" ? (
        <ArrowDownLeft size={14} aria-label="Money in" />
      ) : (
        <ArrowUpRight size={14} className="text-danger" aria-label="Money out" />
      )}
      {r.direction === "incoming" ? "+" : "−"}
      {inrExact(r.amount)}
    </span>
  );
  const icon = (r: Row) => (
    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-raised text-base">
      {r.category?.emoji ?? "🧾"}
    </span>
  );

  return (
    <>
      <PageHeader title="Expenses" description="Money going out and coming in, with receipts.">
        <Link href={adminHref(base, "/expenses/categories")} className="btn">
          <Tags size={16} aria-hidden />
          Categories
        </Link>
        <Link href={adminHref(base, "/purchases/vendors")} className="btn">
          <Store size={16} aria-hidden />
          Vendors
        </Link>
        <Link href={newHref} className="btn btn-primary">
          <Plus size={16} aria-hidden />
          New transaction
        </Link>
      </PageHeader>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          {error.code === "PGRST205" || error.code === "42P01"
            ? "The expenses tables do not exist yet. Run supabase/migrations/0003_expenses.sql in the Supabase SQL editor."
            : `Transactions could not be loaded: ${error.message}`}
        </p>
      ) : (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["Money out", moneyOut, ArrowUpRight, "text-danger"],
                ["Money in", moneyIn, ArrowDownLeft, "text-success"],
                ["Net", net, Scale, "text-muted"],
              ] as const
            ).map(([label, value, Icon, tone]) => (
              <div key={label} className="card p-4">
                <dt className="flex items-center justify-between text-[13px] text-muted">
                  {label}
                  <Icon size={15} className={tone} aria-hidden />
                </dt>
                <dd className="mt-2 font-mono text-xl font-medium tabular-nums">
                  {value < 0 ? "−" : ""}
                  {inrExact(Math.abs(value))}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted">
            Totals of the {rows.length} {rows.length === 1 ? "transaction" : "transactions"} {filtered ? "matching the filters" : "listed"} below.
          </p>

          <ExpenseFilters action={href} filters={f} categories={categories ?? []} />

          {rows.length > 0 && (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <InOutBars data={byMonth(rows, monthsCovering(rows))} />
              <CategoryDonut data={byCategory(rows)} />
              <div className="lg:col-span-2">
                <NetLine data={runningNet(rows)} />
              </div>
            </div>
          )}

          <div className="mt-4">
            {rows.length === 0 ? (
              filtered ? (
                <Empty title="Nothing matches" body="No transaction fits these filters. Widen the dates or amounts, or clear the filters." action={{ href, label: "Clear filters" }} />
              ) : (
                <Empty title="No transactions yet" body="Record the first payment or receipt. Attach the bill so it is easy to find later." steps={["Select New transaction.", "Give the name, amount and date, and choose a category.", "Attach the bill and save."]} action={{ href: newHref, label: "New transaction" }} />
              )
            ) : (
              <>
                {/* Table from md up */}
                <div className="card hidden overflow-hidden md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-line bg-raised text-xs text-muted">
                      <tr>
                        <th scope="col" className="px-4 py-2.5 font-medium">Transaction</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Category</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Date</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id} className="relative border-b border-line transition-colors last:border-0 hover:bg-raised">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {icon(r)}
                              <div className="min-w-0">
                                <Link href={adminHref(base, `/expenses/${r.id}`)} className="font-medium after:absolute after:inset-0 after:content-['']">
                                  {r.name}
                                </Link>
                                <p className="flex items-center gap-1.5 truncate text-xs text-muted">
                                  {r.party ? `${r.direction === "incoming" ? "From" : "To"} ${r.party}` : "No name given"}
                                  {r.receipt_path && <Paperclip size={12} aria-label="Has a receipt" />}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {r.category ? <span className="badge">{r.category.name}</span> : <span className="text-xs text-muted">None</span>}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px] text-muted">{fmtDateTime(r.paid_at)}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">{amount(r)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Cards on phones */}
                <ul className="space-y-3 md:hidden">
                  {rows.map((r) => (
                    <li key={r.id} className="card relative flex items-center gap-3 p-3">
                      {icon(r)}
                      <div className="min-w-0 flex-1">
                        <Link href={adminHref(base, `/expenses/${r.id}`)} className="block truncate font-medium after:absolute after:inset-0 after:content-['']">
                          {r.name}
                        </Link>
                        <p className="flex items-center gap-1.5 truncate text-xs text-muted">
                          {r.category?.name ?? "No category"} · {fmtDateTime(r.paid_at)}
                          {r.receipt_path && <Paperclip size={12} aria-label="Has a receipt" />}
                        </p>
                      </div>
                      <div className="shrink-0">{amount(r)}</div>
                    </li>
                  ))}
                </ul>
                {rows.length === 500 && (
                  <p className="mt-3 text-xs text-muted">Showing the latest 500. Use the filters to see older ones.</p>
                )}
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
