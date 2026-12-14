// Shared by the Sales screens, the invoice builder and the exports.

export const CHANNELS: Record<string, string> = {
  website: "Website",
  whatsapp: "WhatsApp",
  b2b: "B2B",
  sampling: "Sampling",
  replacement: "Replacement",
};
/** Channels an admin can enter by hand. Website orders come from the shop. */
export const MANUAL_CHANNELS = ["whatsapp", "b2b", "sampling", "replacement"] as const;
/** Channels that leave at zero value. */
export const FREE_CHANNELS = ["sampling", "replacement"];

export const ORDER_STATUS: Record<string, { label: string; badge: string }> = {
  pending: { label: "Pending", badge: "badge" },
  confirmed: { label: "Confirmed", badge: "badge badge-warn" },
  dispatched: { label: "Dispatched", badge: "badge badge-warn" },
  delivered: { label: "Delivered", badge: "badge badge-success" },
  cancelled: { label: "Cancelled", badge: "badge badge-danger" },
};
export const PAYMENT_STATUS: Record<string, { label: string; badge: string }> = {
  unpaid: { label: "Unpaid", badge: "badge badge-danger" },
  partial: { label: "Part paid", badge: "badge badge-warn" },
  paid: { label: "Paid", badge: "badge badge-success" },
  not_applicable: { label: "No charge", badge: "badge" },
};
export const PAYMENT_METHODS: Record<string, string> = { bank: "Bank transfer", upi: "UPI", cash: "Cash", razorpay: "Razorpay" };

export type Address = {
  name?: string;
  contact_name?: string;
  gstin?: string;
  phone?: string;
  email?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const addressLines = (a: Address | null | undefined) =>
  a ? [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(", "), a.pincode].filter(Boolean) as string[] : [];

/** Karnataka to Karnataka is CGST + SGST; anything else is IGST. */
export const sameState = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const below100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const below1000 = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : "", below100(n % 100)].filter(Boolean).join(" ");

/** 5184.5 -> "Indian Rupee Five Thousand One Hundred Eighty-Four and Fifty Paise Only" (Indian grouping). */
export function amountInWords(amount: number) {
  const paise = Math.round(amount * 100);
  let rupees = Math.floor(paise / 100);
  const p = paise % 100;
  if (rupees === 0 && p === 0) return "Indian Rupee Zero Only";
  const parts: string[] = [];
  for (const [size, name] of [[10_000_000, "Crore"], [100_000, "Lakh"], [1000, "Thousand"]] as const) {
    if (rupees >= size) {
      parts.push(`${below1000(Math.floor(rupees / size))} ${name}`);
      rupees %= size;
    }
  }
  if (rupees > 0) parts.push(below1000(rupees));
  return `Indian Rupee ${parts.join(" ") || "Zero"}${p ? ` and ${below100(p)} Paise` : ""} Only`;
}

/** What is stored in invoices.snapshot: everything the PDF prints, frozen at issue. */
export type InvoiceLine = {
  description: string;
  sku: string;
  batch: string;
  expiry: string | null;
  hsn: string;
  cans: number;
  rate: number;
  mrp: number;
  gst_percent: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};
export type InvoiceSnapshot = {
  order_number: string;
  channel: string;
  seller: Record<string, string>;
  bill_to: Address;
  ship_to: Address;
  intra_state: boolean;
  lines: InvoiceLine[];
  delivery: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  total_words: string;
  terms: string;
};

/** DUNC_<Customer>_<date>_<time>_DW-26-27-000001.pdf: readable, and safe as a file name. */
export function invoiceFileName(customer: string, issuedAt: string, number: string) {
  const safe = (s: string) => s.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "Customer";
  const d = new Date(issuedAt);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", ...o }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(d).replace(":", "");
  return `DUNC_${safe(customer)}_${part({})}_${time}_${number.replace(/\//g, "-")}.pdf`;
}
