import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { markRead, runChecks } from "@/app/admin/stock-actions";
import { ActionButton } from "@/components/admin/MasterForm";
import { PageHeader, fmtDateTime } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

const SEVERITY: Record<string, { label: string; badge: string }> = {
  danger: { label: "Act now", badge: "badge badge-danger" },
  warning: { label: "Attention", badge: "badge badge-warn" },
  info: { label: "Info", badge: "badge" },
};

export default async function Notifications() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, severity, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = data ?? [];
  const unread = rows.filter((r) => !r.read_at).length;

  return (
    <div className="max-w-3xl">
      <PageHeader title="Notifications" description="Stock that must move, low sleeves, and B2B stock to recall. Checked once a day.">
        <ActionButton action={runChecks} done="Checks finished." className="btn">
          Check now
        </ActionButton>
        {unread > 0 && (
          <ActionButton action={markRead.bind(null, null)} done="All marked as read." className="btn">
            Mark all read
          </ActionButton>
        )}
      </PageHeader>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Notifications could not be loaded: {error.message}
        </p>
      ) : rows.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <p className="font-medium">No alerts</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Nothing needs attention. Press Check now to run the daily checks immediately.</p>
        </div>
      ) : (
        <ul className="card">
          {rows.map((n) => {
            const s = SEVERITY[n.severity] ?? SEVERITY.info;
            // Only follow links that point inside the portal.
            const href = n.link && /^\/[a-z0-9/_-]*$/i.test(n.link) ? adminHref(base, n.link) : null;
            return (
              <li key={n.id} className={`flex items-start gap-3 border-b border-line px-4 py-3 last:border-0 sm:px-5 ${n.read_at ? "opacity-60" : ""}`}>
                <span className={`${s.badge} mt-0.5 shrink-0`}>{s.label}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{n.title}</p>
                  {n.body && <p className="mt-0.5 whitespace-pre-line text-[13px] text-muted">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted">
                    {fmtDateTime(n.created_at)}
                    {href && (
                      <>
                        {" · "}
                        <Link href={href} className="underline hover:text-fg">Open</Link>
                      </>
                    )}
                  </p>
                </div>
                {!n.read_at && (
                  <ActionButton action={markRead.bind(null, n.id)} done="Marked as read." className="btn btn-ghost btn-sm px-2!" title="Mark as read">
                    <Check size={15} aria-hidden />
                  </ActionButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
