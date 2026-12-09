// Shared stock helpers for the portal. Dates are plain "YYYY-MM-DD" strings
// in India time, the same way the database stores them.

export const CANS_PER_BOX = 24;

export type Thresholds = { stock_age_days: number; min_sale_days: number; recall_months: number; low_cans: number };
export const DEFAULT_THRESHOLDS: Thresholds = { stock_age_days: 30, min_sale_days: 60, recall_months: 4, low_cans: 48 };

/** Today's date in India. */
export const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** Whole days from one date to another (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export const fmtDay = (day: string | null) =>
  day
    ? new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })
    : "–";

export const cans = (n: number) => n.toLocaleString("en-IN");

export type StockClass = "fresh" | "ageing" | "sampling" | "expired";

/**
 * Where a received stock line stands today.
 *   expired:  past best-before, must be written off
 *   sampling: returned stock, or too close to expiry to sell
 *   ageing:   sellable, but has sat in the warehouse too long
 *   fresh:    sellable
 */
export function classify(
  line: { expiry_date: string | null; sampling_only: boolean; received_at: string | null },
  t: Thresholds,
  today = todayIST(),
): StockClass {
  if (!line.expiry_date) return "fresh";
  const left = daysBetween(today, line.expiry_date);
  if (left <= 0) return "expired";
  if (line.sampling_only || left < t.min_sale_days) return "sampling";
  if (line.received_at && daysBetween(line.received_at, today) >= t.stock_age_days) return "ageing";
  return "fresh";
}

export const CLASS_LABEL: Record<StockClass, string> = {
  fresh: "Sellable",
  ageing: "Sell first",
  sampling: "Sampling only",
  expired: "Expired",
};
export const CLASS_BADGE: Record<StockClass, string> = {
  fresh: "badge badge-success",
  ageing: "badge badge-warn",
  sampling: "badge badge-warn",
  expired: "badge badge-danger",
};

export const LOT_STATUS: Record<string, { label: string; badge: string }> = {
  ordered: { label: "Ordered", badge: "badge" },
  in_transit: { label: "In transit", badge: "badge badge-warn" },
  received: { label: "Received", badge: "badge badge-success" },
  cancelled: { label: "Cancelled", badge: "badge badge-danger" },
};

export const MOVE_LABEL: Record<string, string> = {
  inward: "Received",
  return_in: "Returned by customer",
  sale: "Sold",
  sampling: "Sampling",
  replacement: "Replacement sent",
  cancelled: "Order cancelled, cans back",
  damage: "Damaged or written off",
  adjust: "Correction",
};
