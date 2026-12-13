"use server";

import { refresh, revalidateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/admin/actions";
import { adminBase, adminHref, requireEdit } from "@/lib/admin/auth";
import { FREE_CHANNELS, type InvoiceLine, type InvoiceSnapshot, amountInWords, round2, sameState } from "@/lib/admin/sales";
import { TAGS } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

// Orders entered by hand, their payments and their invoices. Stock is taken
// and put back only by the database functions confirm_order and cancel_order.

const uuid = /^[0-9a-f-]{36}$/;
const KNOWN = ["22023", "P0002", "42501"];
const readable = (error: { code?: string; message: string }, fallback: string) =>
  KNOWN.includes(error.code ?? "") ? error.message.replace(/^[A-Z_]+:\s*/, "") : fallback;
const fieldErrors = (error: z.ZodError) => {
  const fields: Record<string, string> = {};
  error.issues.forEach((i) => (fields[String(i.path[0])] ??= i.message));
  return fields;
};

const orderHead = z.object({
  channel: z.enum(["whatsapp", "b2b", "sampling", "replacement"]),
  customer_id: z.uuid("Choose a customer."),
  warehouse_id: z.uuid("Choose a warehouse."),
  delivery: z.coerce.number({ message: "Delivery must be a number." }).min(0, "Delivery cannot be below 0.").max(100_000),
  notes: z.string().trim().max(500, "Keep the note under 500 characters."),
  ship_name: z.string().trim().max(120),
  ship_line1: z.string().trim().max(120),
  ship_line2: z.string().trim().max(120),
  ship_city: z.string().trim().max(60),
  ship_state: z.string().trim().max(60),
  ship_pincode: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit PIN code.").or(z.literal("")),
});

/** Fields per flavour: cans_<product id> and price_<product id> (per can, before GST). */
export async function createOrder(_prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("sales");
  const head = orderHead.safeParse(Object.fromEntries(form));
  if (!head.success) return { error: "Check the highlighted fields.", fields: fieldErrors(head.error) };
  const v = head.data;
  const free = FREE_CHANNELS.includes(v.channel);

  const supabase = await createClient();
  const [{ data: customer }, { data: products }] = await Promise.all([
    supabase.from("customers").select("id, name, contact_name, email, phone, gstin, line1, line2, city, state, pincode").eq("id", v.customer_id).maybeSingle(),
    supabase.from("items").select("id, name, sku, hsn_code, gst_percent, mrp"),
  ]);
  if (!customer) return { error: "Choose a customer.", fields: { customer_id: "Choose a customer." } };

  const fields: Record<string, string> = {};
  const lines = [];
  for (const p of products ?? []) {
    const rawCans = String(form.get(`cans_${p.id}`) ?? "").trim();
    if (!rawCans || rawCans === "0") continue;
    const cans = Number(rawCans);
    const price = free ? 0 : Number(String(form.get(`price_${p.id}`) ?? "").trim() || NaN);
    if (!Number.isInteger(cans) || cans < 1 || cans > 100_000) fields[`cans_${p.id}`] = "Enter a whole number of cans.";
    if (!Number.isFinite(price) || price < 0 || price > 100_000) fields[`price_${p.id}`] = "Enter the price for one can, before GST.";
    if (fields[`cans_${p.id}`] || fields[`price_${p.id}`]) continue;
    const taxable = round2(cans * price);
    const tax = round2((taxable * Number(p.gst_percent)) / 100);
    lines.push({
      product_id: p.id,
      description: p.name,
      cans,
      unit_price: round2(price),
      mrp: Number(p.mrp),
      hsn_code: p.hsn_code,
      gst_percent: Number(p.gst_percent),
      taxable,
      tax,
      total: round2(taxable + tax),
    });
  }
  if (Object.keys(fields).length) return { error: "Check the highlighted fields.", fields };
  if (lines.length === 0) return { error: "Enter the cans for at least one flavour." };

  const bill = {
    name: customer.name,
    contact_name: customer.contact_name ?? "",
    gstin: customer.gstin ?? "",
    phone: customer.phone ?? "",
    email: customer.email ?? "",
    line1: customer.line1,
    line2: customer.line2,
    city: customer.city,
    state: customer.state,
    pincode: customer.pincode ?? "",
  };
  // A ship-to address is used only when at least its first line and state are given.
  const ship = v.ship_line1
    ? { ...bill, name: v.ship_name || bill.name, line1: v.ship_line1, line2: v.ship_line2, city: v.ship_city, state: v.ship_state || bill.state, pincode: v.ship_pincode }
    : bill;
  if (!ship.state) {
    return { error: "The customer has no state. Add it under Customers: GST depends on it.", fields: { customer_id: "This customer has no state saved." } };
  }
  const delivery = free ? 0 : round2(v.delivery);
  const subtotal = round2(lines.reduce((n, l) => n + l.taxable, 0));
  const tax = round2(lines.reduce((n, l) => n + l.tax, 0));

  const { data: order, error } = await supabase
    .from("orders")
    .insert({
      channel: v.channel,
      customer_id: customer.id,
      bill_to: bill,
      ship_to: ship,
      warehouse_id: v.warehouse_id,
      subtotal,
      tax,
      delivery,
      total: round2(subtotal + tax + delivery),
      payment_status: free ? "not_applicable" : "unpaid",
      notes: v.notes || null,
    })
    .select("id")
    .single();
  if (error || !order) {
    console.error("createOrder failed:", error?.message);
    return { error: "The order could not be saved. Try again." };
  }
  const saved = await supabase.from("order_items").insert(lines.map((l) => ({ ...l, order_id: order.id })));
  if (saved.error) {
    console.error("createOrder lines failed:", saved.error.message);
    await supabase.from("orders").delete().eq("id", order.id);
    return { error: "The order could not be saved. Try again." };
  }
  return { ok: true, href: adminHref(await adminBase(), `/sales/orders/${order.id}`) };
}

/** Takes the cans out of stock, earliest best-before first. */
export async function confirmOrder(id: string): Promise<FormState> {
  await requireEdit("sales");
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_order", { p_order: id });
  if (error) {
    if (!KNOWN.includes(error.code ?? "")) console.error("confirmOrder failed:", error.message);
    return { error: readable(error, "The order could not be confirmed. Try again.") };
  }
  revalidateTag(TAGS.catalog, { expire: 0 });
  refresh();
  return { ok: true };
}

export async function cancelOrder(id: string): Promise<FormState> {
  await requireEdit("sales");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", { p_order: id });
  if (error) {
    if (!KNOWN.includes(error.code ?? "")) console.error("cancelOrder failed:", error.message);
    return { error: readable(error, "The order could not be cancelled. Try again.") };
  }
  revalidateTag(TAGS.catalog, { expire: 0 });
  refresh();
  return { ok: true };
}

/** confirmed -> dispatched -> delivered. The tracking note is optional. */
export async function moveOrder(id: string, to: "dispatched" | "delivered", _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("sales");
  const note = String(form.get("tracking_note") ?? "").trim().slice(0, 300);
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("orders")
    .update(to === "dispatched" ? { status: to, dispatched_at: now, tracking_note: note || null } : { status: to, delivered_at: now, ...(note ? { tracking_note: note } : {}) })
    .eq("id", id)
    .eq("status", to === "dispatched" ? "confirmed" : "dispatched")
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("moveOrder failed:", error.message);
    return { error: to === "dispatched" ? "Only a confirmed order can be dispatched." : "Only a dispatched order can be marked delivered." };
  }
  refresh();
  return { ok: true };
}

const paymentSchema = z.object({
  method: z.enum(["bank", "upi", "cash"]),
  amount: z.coerce.number({ message: "Enter the amount." }).positive("Enter the amount.").max(100_000_000),
  reference: z.string().trim().max(80, "Keep the reference under 80 characters."),
  received_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
});

export async function recordPayment(orderId: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireEdit("sales");
  const parsed = paymentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const [{ data: order }, { data: paid }] = await Promise.all([
    supabase.from("orders").select("id, total, status").eq("id", orderId).maybeSingle(),
    supabase.from("payments").select("amount").eq("order_id", orderId),
  ]);
  if (!order) return { error: "Order not found." };
  if (order.status === "cancelled") return { error: "This order is cancelled." };
  const before = round2((paid ?? []).reduce((n, p) => n + Number(p.amount), 0));
  const due = round2(Number(order.total) - before);
  if (v.amount > due + 0.005) {
    const message = `Only ₹${due.toLocaleString("en-IN")} is due on this order.`;
    return { error: message, fields: { amount: message } };
  }
  const { error } = await supabase.from("payments").insert({
    order_id: orderId,
    method: v.method,
    amount: round2(v.amount),
    reference: v.reference || null,
    // Noon India time on the chosen day.
    received_at: `${v.received_on}T12:00:00+05:30`,
  });
  if (error) {
    console.error("recordPayment failed:", error.message);
    return { error: "The payment could not be saved. Try again." };
  }
  const status = round2(before + v.amount) >= Number(order.total) - 0.005 ? "paid" : "partial";
  const marked = await supabase.from("orders").update({ payment_status: status }).eq("id", orderId);
  if (marked.error) console.error("recordPayment status failed:", marked.error.message);
  refresh();
  return { ok: true };
}

type Movement = { order_item_id: string; cans: number; lot_item: { expiry_date: string | null; batch: { code: string } | null } | null };

/** Freezes everything the PDF prints, takes the next number in the series and saves the document. */
export async function issueInvoice(orderId: string, kind: "tax_invoice" | "quotation"): Promise<FormState> {
  await requireEdit("sales");
  if (!uuid.test(orderId)) return { error: "Order not found." };
  const supabase = await createClient();
  const [{ data: order }, { data: setting }] = await Promise.all([
    supabase
      .from("orders")
      .select("id, number, channel, status, bill_to, ship_to, delivery, total, order_items(id, description, cans, unit_price, mrp, hsn_code, gst_percent, taxable, tax, total, product:items(sku))")
      .eq("id", orderId)
      .maybeSingle(),
    supabase.from("app_settings").select("value").eq("key", "company").maybeSingle(),
  ]);
  if (!order) return { error: "Order not found." };
  const seller = (setting?.value ?? {}) as Record<string, string>;
  if (!seller.legal_name || !seller.gstin || !seller.address || !seller.state) {
    return { error: "Fill in the company name, address, state and GSTIN under Settings first. They are printed on every invoice." };
  }
  if (kind === "tax_invoice" && !["confirmed", "dispatched", "delivered"].includes(order.status)) {
    return { error: "Confirm the order first. The invoice lists the batch and best-before date of the cans that were taken." };
  }
  if (kind === "quotation" && order.status === "cancelled") return { error: "This order is cancelled." };

  const items = order.order_items as unknown as {
    id: string; description: string; cans: number; unit_price: number; mrp: number; hsn_code: string; gst_percent: number; taxable: number; tax: number; total: number; product: { sku: string } | null;
  }[];
  const { data: moves } = await supabase
    .from("stock_movements")
    .select("order_item_id, cans, lot_item:lot_items(expiry_date, batch:batches(code))")
    .in("order_item_id", items.map((i) => i.id));
  const ship = order.ship_to as Record<string, string>;
  const intra = sameState(ship.state, seller.state);

  const lines: InvoiceLine[] = [];
  for (const item of items) {
    // Cans taken per batch for this line (cancellations already netted off).
    const byBatch = new Map<string, { batch: string; expiry: string | null; cans: number }>();
    for (const m of ((moves ?? []) as unknown as Movement[]).filter((x) => x.order_item_id === item.id)) {
      const key = `${m.lot_item?.batch?.code ?? "–"}|${m.lot_item?.expiry_date ?? ""}`;
      const row = byBatch.get(key) ?? { batch: m.lot_item?.batch?.code ?? "–", expiry: m.lot_item?.expiry_date ?? null, cans: 0 };
      row.cans -= m.cans;
      byBatch.set(key, row);
    }
    const parts = [...byBatch.values()].filter((b) => b.cans > 0);
    const split = parts.length && parts.reduce((n, b) => n + b.cans, 0) === item.cans ? parts : [{ batch: "–", expiry: null, cans: item.cans }];
    let taxableLeft = Number(item.taxable);
    let taxLeft = Number(item.tax);
    split.forEach((part, index) => {
      const last = index === split.length - 1;
      const taxable = last ? round2(taxableLeft) : round2((Number(item.taxable) * part.cans) / item.cans);
      const tax = last ? round2(taxLeft) : round2((Number(item.tax) * part.cans) / item.cans);
      taxableLeft -= taxable;
      taxLeft -= tax;
      const half = round2(tax / 2);
      lines.push({
        description: item.description,
        sku: item.product?.sku ?? "",
        batch: part.batch,
        expiry: part.expiry,
        hsn: item.hsn_code,
        cans: part.cans,
        rate: Number(item.unit_price),
        mrp: Number(item.mrp),
        gst_percent: Number(item.gst_percent),
        taxable,
        cgst: intra ? half : 0,
        sgst: intra ? round2(tax - half) : 0,
        igst: intra ? 0 : tax,
        total: round2(taxable + tax),
      });
    });
  }
  const sum = (k: "taxable" | "cgst" | "sgst" | "igst") => round2(lines.reduce((n, l) => n + l[k], 0));
  const total = Number(order.total);
  const snapshot: InvoiceSnapshot = {
    order_number: order.number,
    channel: order.channel,
    seller,
    bill_to: order.bill_to as InvoiceSnapshot["bill_to"],
    ship_to: ship,
    intra_state: intra,
    lines,
    delivery: Number(order.delivery),
    taxable: sum("taxable"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    igst: sum("igst"),
    total,
    total_words: amountInWords(total),
    terms: seller.terms ?? "",
  };

  const { data: number, error: numberError } = await supabase.rpc("next_document_number", { p_series: kind === "tax_invoice" ? "DW" : "DQ" });
  if (numberError || !number) {
    console.error("issueInvoice number failed:", numberError?.message);
    return { error: "A document number could not be taken. Try again." };
  }
  const { error } = await supabase.from("invoices").insert({
    number,
    kind,
    order_id: order.id,
    place_of_supply: ship.state,
    snapshot,
    taxable: snapshot.taxable,
    tax: round2(snapshot.cgst + snapshot.sgst + snapshot.igst),
    total,
  });
  if (error) {
    if (error.code === "23505") return { error: "This order already has a tax invoice. Cancel that one before issuing another." };
    console.error("issueInvoice failed:", error.message);
    return { error: "The document could not be saved. Try again." };
  }
  refresh();
  return { ok: true };
}

export async function cancelInvoice(id: string): Promise<FormState> {
  await requireEdit("sales");
  const supabase = await createClient();
  const { error } = await supabase.from("invoices").update({ status: "cancelled" }).eq("id", id).eq("status", "issued");
  if (error) {
    console.error("cancelInvoice failed:", error.message);
    return { error: "The document could not be cancelled. Try again." };
  }
  refresh();
  return { ok: true };
}
