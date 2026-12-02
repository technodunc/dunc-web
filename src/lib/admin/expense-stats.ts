// Pure helpers that turn a list of transactions into chart data.
// Dates are bucketed in India time, like everywhere else in the portal.

export type StatRow = {
  direction: "outgoing" | "incoming";
  amount: number;
  paid_at: string;
  category: { name: string; emoji: string } | null;
};

const IST = "Asia/Kolkata";
const parts = (d: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  ) as { year: string; month: string; day: string };

/** "2026-12" for a moment in time, in India. */
export const monthKey = (iso: string | Date) => {
  const p = parts(new Date(iso));
  return `${p.year}-${p.month}`;
};
const dayKey = (iso: string) => {
  const p = parts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}`;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
};
const dayLabel = (key: string) => {
  const [, m, d] = key.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
};

/** The `count` month keys ending at `end`, oldest first. */
export function lastMonths(count: number, end: Date = new Date()) {
  const [y, m] = monthKey(end).split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export type MonthPoint = { label: string; in: number; out: number };

/** Money in and out for each of the given months (empty months stay at 0). */
export function byMonth(rows: StatRow[], months: string[]): MonthPoint[] {
  const map = new Map(months.map((k) => [k, { label: monthLabel(k), in: 0, out: 0 }]));
  for (const r of rows) {
    const point = map.get(monthKey(r.paid_at));
    if (!point) continue;
    if (r.direction === "incoming") point.in += r.amount;
    else point.out += r.amount;
  }
  return [...map.values()];
}

/** Every month from the earliest row to the latest, at most the last 12. */
export function monthsCovering(rows: StatRow[]) {
  if (rows.length === 0) return lastMonths(6);
  const keys = rows.map((r) => monthKey(r.paid_at)).sort();
  const [y1, m1] = keys[0].split("-").map(Number);
  const [y2, m2] = keys[keys.length - 1].split("-").map(Number);
  const span = Math.max(1, (y2 - y1) * 12 + (m2 - m1) + 1);
  // Never fewer than 3 columns, so a single month does not look like a lone bar.
  return lastMonths(Math.min(12, Math.max(3, span)), new Date(Date.UTC(y2, m2 - 1, 15)));
}

export type NetPoint = { label: string; net: number };

/** Running balance (money in minus money out), one point per day with activity. */
export function runningNet(rows: StatRow[]): NetPoint[] {
  const days = new Map<string, number>();
  for (const r of rows) {
    const k = dayKey(r.paid_at);
    days.set(k, (days.get(k) ?? 0) + (r.direction === "incoming" ? r.amount : -r.amount));
  }
  let net = 0;
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, change]) => ({ label: dayLabel(k), net: (net += change) }));
}

export type Slice = { name: string; emoji: string; value: number };

/** Money out per category, biggest first; anything past `max` folds into Other. */
export function byCategory(rows: StatRow[], max = 5): Slice[] {
  const map = new Map<string, Slice>();
  for (const r of rows) {
    if (r.direction !== "outgoing") continue;
    const name = r.category?.name ?? "No category";
    const slice = map.get(name) ?? { name, emoji: r.category?.emoji ?? "🧾", value: 0 };
    slice.value += r.amount;
    map.set(name, slice);
  }
  const sorted = [...map.values()].sort((a, b) => b.value - a.value);
  if (sorted.length <= max) return sorted;
  const rest = sorted.slice(max).reduce((n, s) => n + s.value, 0);
  return [...sorted.slice(0, max), { name: "Other", emoji: "➕", value: rest }];
}
