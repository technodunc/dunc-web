import Link from "next/link";

/** Page title row with an optional action on the right. */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:mb-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-muted">{description}</p>
        )}
      </div>
      {children && (
        <div data-tour="actions" className="flex shrink-0 items-center gap-2">{children}</div>
      )}
    </div>
  );
}

/** What a list shows when it has nothing in it: what the screen is for, the
    steps to fill it, and one button for the first step. */
export function Empty({
  title,
  body,
  steps,
  action,
}: {
  title: string;
  body: string;
  steps?: string[];
  action?: { href: string; label: string };
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      {steps && (
        <ol className="empty-steps">
          {steps.map((s, i) => (
            <li key={s}>
              <span className="steps-dot" aria-hidden>
                {i + 1}
              </span>
              <span className="pt-0.5">
                <span className="sr-only">Step {i + 1}: </span>
                {s}
              </span>
            </li>
          ))}
        </ol>
      )}
      {action && (
        <Link href={action.href} className="btn btn-primary mt-5">
          {action.label}
        </Link>
      )}
    </div>
  );
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/** Rupees with paise only when there are any, e.g. ₹1,250 or ₹1,250.50. */
export const inrExact = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Date and time in India, e.g. 2 Dec 2026, 2:30 pm. */
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
