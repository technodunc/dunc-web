import type { Metadata } from "next";
import { MasterForm, type FieldDef } from "@/components/admin/MasterForm";
import { PageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { fmtDay, todayIST } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Coupons" };

export default async function Coupons() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("coupons")
    .select("id, code, percent, valid_from, valid_until, is_active, max_uses, used_count")
    .order("created_at", { ascending: false });
  const today = todayIST();
  const rows = (data ?? []).map((c) => ({ ...c, percent: Number(c.percent), max_uses: c.max_uses ?? "" }));

  const fields: FieldDef[] = [
    { name: "code", required: true, section: "Offer", label: "Code", placeholder: "e.g. DUNC10", span: 4, mono: true, hint: "Letters and numbers, no spaces." },
    { name: "percent", required: true, section: "Offer", label: "Percent off", type: "number", span: 2, placeholder: "10" },
    { name: "valid_from", required: true, section: "Validity", label: "Valid from", type: "date", span: 3, defaultValue: today },
    { name: "valid_until", required: true, section: "Validity", label: "Valid until", type: "date", span: 3, hint: "Works up to the end of this day." },
    { name: "max_uses", section: "Validity", label: "Limit of uses", type: "number", span: 4, hint: "Leave empty for no limit." },
    { name: "is_active", section: "Validity", label: "Switched on", type: "checkbox", span: 8 },
  ];
  const state = (c: (typeof rows)[number]) =>
    !c.is_active
      ? { label: "Off", badge: "badge" }
      : c.valid_until < today
        ? { label: "Ended", badge: "badge badge-danger" }
        : c.valid_from > today
          ? { label: "Not started", badge: "badge badge-warn" }
          : c.max_uses !== "" && c.used_count >= Number(c.max_uses)
            ? { label: "Used up", badge: "badge badge-danger" }
            : { label: "Live", badge: "badge badge-success" };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Coupons" description="A code the customer types at checkout for a percentage off the cans. Delivery is not discounted." />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Coupons could not be loaded: {error.message}
        </p>
      ) : (
        <>
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-medium">Add a coupon</h2>
            <MasterForm kind="coupons" row={null} fields={fields} noun="coupon" />
          </section>
          <section className="card mt-6">
            <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
              All coupons <span className="font-normal text-muted">· {rows.length}</span>
            </h2>
            {rows.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No coupons yet.</p>
            ) : (
              <ul>
                {rows.map((c) => {
                  const s = state(c);
                  return (
                    <li key={c.id} className="border-b border-line last:border-0">
                      <details className="group">
                        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                          <span className="font-mono text-sm font-medium">{c.code}</span>
                          <span className="text-sm">{c.percent}% off</span>
                          <span className="min-w-0 flex-1 truncate text-[13px] text-muted">
                            {fmtDay(c.valid_from)} to {fmtDay(c.valid_until)} · used {c.used_count}
                            {c.max_uses !== "" && ` of ${c.max_uses}`}
                          </span>
                          <span className={s.badge}>{s.label}</span>
                        </summary>
                        <div className="border-t border-line bg-bg px-4 py-4 sm:px-5">
                          <MasterForm kind="coupons" row={c} fields={fields} noun="coupon" />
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
