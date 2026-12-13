"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthPoint, NetPoint, Slice } from "@/lib/admin/expense-stats";

// Charts for the portal. Colours come from the --viz-* tokens in admin.css,
// so they follow light and dark. Text is always in the normal text colours;
// a coloured mark next to it says which series it is.

const SERIES = { in: "var(--viz-1)", out: "var(--viz-2)" } as const;
const SLICE = [
  "var(--viz-1)",
  "var(--viz-2)",
  "var(--viz-3)",
  "var(--viz-4)",
  "var(--viz-5)",
];

const rupees = (n: number) =>
  `${n < 0 ? "−" : ""}₹${Math.abs(n).toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
/** Short axis figures: ₹1.2L, ₹45k, ₹800. */
const compact = (n: number) => {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1e7) return `${sign}₹${+(a / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${sign}₹${+(a / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${sign}₹${+(a / 1e3).toFixed(1)}k`;
  return `${sign}₹${a}`;
};

const axis = {
  tick: { fill: "var(--a-muted)", fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

type TipItem = {
  name?: string | number;
  value?: number | string;
  color?: string;
};
function Tip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: string | number;
  payload?: readonly TipItem[];
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card px-3 py-2 text-xs shadow-lg">
      {label !== undefined && <p className="mb-1 font-medium">{label}</p>}
      {payload.map((p) => (
        <p key={String(p.name)} className="flex items-center gap-2 text-muted">
          <span
            aria-hidden
            className="h-2 w-2 rounded-full"
            style={{ background: p.color }}
          />
          {p.name}
          <span className="ml-auto pl-4 font-mono tabular-nums text-fg">
            {rupees(Number(p.value))}
          </span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-2 w-2 rounded-full"
            style={{ background: i.color }}
          />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

export function ChartCard({
  title,
  note,
  legend,
  children,
  className = "",
}: {
  title: string;
  note?: string;
  legend?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card flex min-w-0 flex-col p-4 ${className}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
        </div>
        {legend}
      </div>
      {children}
    </section>
  );
}

const Nothing = ({ children }: { children: React.ReactNode }) => (
  <p className="flex h-56 items-center justify-center px-4 text-center text-[13px] text-muted">
    {children}
  </p>
);

/** Bar graph: money in beside money out, one pair per month. */
export function InOutBars({
  data,
  title = "Money in and out by month",
  note,
}: {
  data: MonthPoint[];
  title?: string;
  note?: string;
}) {
  const empty = data.every((d) => d.in === 0 && d.out === 0);
  return (
    <ChartCard
      title={title}
      note={note}
      legend={
        <Legend
          items={[
            { label: "Money in", color: SERIES.in },
            { label: "Money out", color: SERIES.out },
          ]}
        />
      }
    >
      {empty ? (
        <Nothing>No transactions in these months yet.</Nothing>
      ) : (
        <div
          className="h-56"
          role="img"
          aria-label={`${title}. ${data.map((d) => `${d.label}: in ${rupees(d.in)}, out ${rupees(d.out)}`).join("; ")}.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              barGap={2}
              barCategoryGap="28%"
              margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--a-line)" />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} width={52} tickFormatter={compact} />
              <Tooltip content={<Tip />} cursor={{ fill: "var(--a-raised)" }} />
              <Bar
                dataKey="in"
                name="Money in"
                fill={SERIES.in}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
              <Bar
                dataKey="out"
                name="Money out"
                fill={SERIES.out}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

/** Line graph: the running balance, money in minus money out. */
export function NetLine({ data }: { data: NetPoint[] }) {
  const title = "Running balance";
  return (
    <ChartCard
      title={title}
      note="Money in minus money out, added up day by day."
    >
      {data.length < 2 ? (
        <Nothing>Needs transactions on at least two different days.</Nothing>
      ) : (
        <div
          className="h-56"
          role="img"
          aria-label={`${title}. From ${rupees(data[0].net)} on ${data[0].label} to ${rupees(data[data.length - 1].net)} on ${data[data.length - 1].label}.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--a-line)" />
              <XAxis dataKey="label" {...axis} minTickGap={24} />
              <YAxis {...axis} width={52} tickFormatter={compact} />
              <ReferenceLine y={0} stroke="var(--a-line-strong)" />
              <Tooltip
                content={<Tip />}
                cursor={{ stroke: "var(--a-line-strong)" }}
              />
              <Line
                dataKey="net"
                name="Balance"
                type="monotone"
                stroke="var(--viz-1)"
                strokeWidth={2}
                dot={
                  data.length <= 31
                    ? {
                        r: 3,
                        fill: "var(--viz-1)",
                        stroke: "var(--a-surface)",
                        strokeWidth: 2,
                      }
                    : false
                }
                activeDot={{ r: 5, stroke: "var(--a-surface)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

/** Line graph: sales for each day (or month) of the chosen period. */
export function SalesLine({
  data,
  note,
  className,
}: {
  data: { label: string; sales: number }[];
  note?: string;
  className?: string;
}) {
  const title = "Sales overview";
  const total = data.reduce((n, d) => n + d.sales, 0);
  const best = data.reduce(
    (a, b) => (b.sales > a.sales ? b : a),
    data[0] ?? { label: "", sales: 0 },
  );
  return (
    <ChartCard title={title} note={note} className={className}>
      {total === 0 ? (
        <Nothing>No confirmed sales in this period.</Nothing>
      ) : (
        <div
          className="h-56"
          role="img"
          aria-label={`${title}. ${rupees(total)} in total. Highest: ${rupees(best.sales)} on ${best.label}.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--a-line)" />
              <XAxis dataKey="label" {...axis} minTickGap={24} />
              <YAxis {...axis} width={52} tickFormatter={compact} />
              <Tooltip
                content={<Tip />}
                cursor={{ stroke: "var(--a-line-strong)" }}
              />
              <Line
                dataKey="sales"
                name="Sales"
                type="monotone"
                stroke="var(--viz-1)"
                strokeWidth={2}
                dot={
                  data.length <= 31
                    ? {
                        r: 3,
                        fill: "var(--viz-1)",
                        stroke: "var(--a-surface)",
                        strokeWidth: 2,
                      }
                    : false
                }
                activeDot={{ r: 5, stroke: "var(--a-surface)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

/** Pie chart: where the money went, with each share listed beside it. */
export function CategoryDonut({
  data,
  title = "Spending by category",
  note,
}: {
  data: Slice[];
  title?: string;
  note?: string;
}) {
  const total = data.reduce((n, s) => n + s.value, 0);
  const color = (s: Slice, i: number) =>
    s.name === "Other" ? "var(--viz-other)" : SLICE[i];
  return (
    <ChartCard title={title} note={note}>
      {total === 0 ? (
        <Nothing>No money out to break down yet.</Nothing>
      ) : (
        <div className="flex flex-1 flex-col items-center gap-4 sm:flex-row">
          <div
            className="relative h-44 w-44 shrink-0"
            role="img"
            aria-label={`${title}. ${data.map((s) => `${s.name}: ${rupees(s.value)}`).join("; ")}.`}
          >
            {/* Before the chart, so the hover tooltip is drawn on top of it. */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] text-muted">Total out</span>
              <span className="font-mono text-sm font-medium tabular-nums">
                {compact(total)}
              </span>
            </div>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip content={<Tip />} wrapperStyle={{ zIndex: 10 }} />
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="100%"
                  startAngle={90}
                  endAngle={-270}
                  stroke="var(--a-surface)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {data.map((s, i) => (
                    <Cell key={s.name} fill={color(s, i)} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="w-full min-w-0 space-y-1.5 text-[13px]">
            {data.map((s, i) => (
              <li key={s.name} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: color(s, i) }}
                />
                <span className="min-w-0 flex-1 truncate">
                  <span aria-hidden>{s.emoji} </span>
                  {s.name}
                </span>
                <span className="font-mono tabular-nums">
                  {rupees(s.value)}
                </span>
                <span className="w-10 text-right text-xs tabular-nums text-muted">
                  {Math.round((s.value / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}
