import { Check, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { dismissReorder } from "@/app/admin/purchase-actions";
import { adminHref } from "@/lib/admin/auth";
import { DENY_DAYS, type Suggestion } from "@/lib/admin/reorder";
import { ActionButton } from "./MasterForm";

/**
 * "Stock is at its reorder level. Raise a purchase order?" Approve opens the
 * order form with the quantity filled in; Deny hides the line for a week.
 * Shown on the Dashboard and on Purchases.
 */
export function ReorderAlerts({
  suggestions,
  base,
  canEdit,
}: {
  suggestions: Suggestion[];
  base: string;
  canEdit: boolean;
}) {
  if (suggestions.length === 0) return null;
  const n = (x: number) => x.toLocaleString("en-IN");
  return (
    <section
      aria-label="Purchase orders to raise"
      className="card mb-6 border-warn"
    >
      <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-medium sm:px-5">
        <TriangleAlert size={15} className="text-warn" aria-hidden />
        Raise a purchase order?{" "}
        <span className="font-normal text-muted">· {suggestions.length}</span>
      </h2>
      <ul>
        {suggestions.map((s) => {
          const approve =
            s.kind === "item"
              ? adminHref(
                  base,
                  `/purchases/orders/new?item=${s.id}&cans=${s.suggested}`,
                )
              : adminHref(
                  base,
                  `/purchases/sleeves?sleeve=${s.id}&qty=${s.suggested}#new-order`,
                );
          return (
            <li
              key={`${s.kind}:${s.id}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 last:border-0 sm:px-5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {s.name}{" "}
                  <span className="badge ml-1">
                    {s.kind === "item" ? "Cans" : "Sleeves"}
                  </span>
                </p>
                <p className="text-[13px] text-muted">
                  {n(s.have)} left. Reorder level is {n(s.level)}. Suggested
                  order: {n(s.suggested)}.
                </p>
              </div>
              {canEdit && (
                <div className="flex items-center gap-2">
                  <ActionButton
                    action={dismissReorder.bind(null, s.kind, s.id)}
                    done={`Hidden for ${DENY_DAYS} days.`}
                    className="btn btn-sm"
                  >
                    <X size={14} aria-hidden />
                    Deny
                  </ActionButton>
                  <Link href={approve} className="btn btn-primary btn-sm">
                    <Check size={14} aria-hidden />
                    Approve
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
