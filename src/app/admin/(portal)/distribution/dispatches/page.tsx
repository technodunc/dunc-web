import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader, fmtDate } from "@/components/admin/ui";
import { adminBase, adminHref, requireAccess } from "@/lib/admin/auth";
import { CHANNELS } from "@/lib/admin/sales";
import { cans } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dispatches" };

type Row = {
  id: string;
  number: string;
  channel: string;
  status: "confirmed" | "dispatched" | "delivered";
  ship_to: { name?: string; city?: string; pincode?: string } | null;
  tracking_note: string | null;
  confirmed_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  warehouse: { name: string } | null;
  order_items: { cans: number }[];
};

const GROUPS = [
  { status: "confirmed", title: "To dispatch", empty: "Nothing is waiting to leave the warehouse.", date: "confirmed_at", word: "confirmed" },
  { status: "dispatched", title: "On the way", empty: "Nothing is on the way.", date: "dispatched_at", word: "dispatched" },
  { status: "delivered", title: "Delivered in the last 30 days", empty: "Nothing was delivered in the last 30 days.", date: "delivered_at", word: "delivered" },
] as const;

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

// What must leave the warehouse, what is on the way and what has arrived.
// An order is dispatched and delivered from its own page under Sales.
export default async function Dispatches() {
  const admin = await requireAccess("distribution");
  const base = await adminBase();
  const supabase = await createClient();
  const since = daysAgo(30);
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, number, channel, status, ship_to, tracking_note, confirmed_at, dispatched_at, delivered_at, warehouse:warehouses(name), order_items(cans)",
    )
    .or(`status.in.(confirmed,dispatched),and(status.eq.delivered,delivered_at.gte."${since}")`)
    .order("created_at", { ascending: false })
    .limit(500);
  const rows = (data ?? []) as unknown as Row[];
  const canOpen = admin.access.sales.view;

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Dispatches"
        description="Orders by where the cans are: waiting in the warehouse, on the way, or delivered. Mark an order dispatched or delivered from its page under Sales."
      />
      <section className="card mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5" aria-label="Delivery partner">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Delivery partner: arranged by hand</p>
          <p className="text-[13px] text-muted">
            Book the delivery yourself (for example with Porter), then write the partner and tracking number in the order&apos;s tracking note. A courier
            integration such as Shiprocket will connect here later and fill this in automatically.
          </p>
        </div>
        <span className="badge">Integration not connected</span>
      </section>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Dispatches could not be loaded: {error.message}
        </p>
      ) : rows.length === 0 ? (
        <Empty title="No dispatches yet" body="A confirmed order appears here until it is delivered." steps={["Confirm an order under Sales, Orders.", "Mark it dispatched when the cans leave the warehouse.", "Mark it delivered when the customer has the cans."]} />
      ) : (
        <div className="space-y-6">
          {GROUPS.map((g) => {
            const list = rows.filter((r) => r.status === g.status);
            return (
              <section key={g.status} className="card">
                <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
                  {g.title} <span className="font-normal text-muted">· {list.length}</span>
                </h2>
                {list.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-muted">{g.empty}</p>
                ) : (
                  <ul>
                    {list.map((r) => {
                      const when = r[g.date];
                      const total = r.order_items.reduce((n, i) => n + i.cans, 0);
                      return (
                        <li key={r.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-3 last:border-0 hover:bg-raised sm:px-5">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm">
                              {canOpen ? (
                                <Link href={adminHref(base, `/sales/orders/${r.id}`)} className="font-mono font-medium after:absolute after:inset-0 after:content-['']">
                                  {r.number}
                                </Link>
                              ) : (
                                <span className="font-mono font-medium">{r.number}</span>
                              )}
                              <span className="text-muted"> · {r.ship_to?.name ?? "No name"}</span>
                            </p>
                            <p className="truncate text-[13px] text-muted">
                              {[r.ship_to?.city, r.ship_to?.pincode].filter(Boolean).join(" ") || "No address"} · from {r.warehouse?.name ?? "no warehouse"}
                              {r.tracking_note && ` · ${r.tracking_note}`}
                            </p>
                          </div>
                          <p className="text-xs text-muted">
                            {cans(total)} cans{when && ` · ${g.word} ${fmtDate(when)}`}
                          </p>
                          <span className="badge">{CHANNELS[r.channel] ?? r.channel}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
