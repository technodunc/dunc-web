import { createHmac } from "node:crypto";
import { z } from "zod";
import { getCities, getProducts } from "@/lib/catalog";
import { areaFor, cartSchema, couponCodeSchema, describeItems, shippingSchema, totals } from "@/lib/checkout";
import { checkCoupon } from "@/lib/coupons";
import { packPrice } from "@/lib/products";
import { createAdminClient } from "@/lib/supabase/admin";

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Step 1 of a Razorpay payment: create an order for the cart.
 *
 * The amount is worked out here from the pack prices in the database, never
 * taken from the browser. The cart is checked against the cans that can be
 * sold today and the coupon is checked again. The order and its lines are
 * saved as "pending"; the verify route confirms it once the payment is proven.
 * Needs RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and SUPABASE_SECRET_KEY in the
 * environment (see .env.example). The secrets stay on the server.
 */
export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const [products, cities] = await Promise.all([getProducts(), getCities()]);
  const bodySchema = z.object({
    items: cartSchema,
    shipping: shippingSchema(cities),
    coupon: couponCodeSchema.optional(),
  });
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid", issues: parsed.error.issues }, { status: 400 });
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  const admin = createAdminClient();
  if (!keyId || !secret || !admin) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  const { items, shipping } = parsed.data;
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  // Every line must be a pack that is on sale; cans wanted per flavour are
  // checked against what can be sold.
  const cans = new Map<string, number>();
  for (const i of items) {
    const p = bySlug.get(i.slug);
    if (!p || !p.packs.some((k) => k.cans === i.pack)) {
      return Response.json({ error: "invalid" }, { status: 400 });
    }
    cans.set(i.slug, (cans.get(i.slug) ?? 0) + i.qty * i.pack);
  }
  for (const [slug, wanted] of cans) {
    const p = bySlug.get(slug)!;
    if (wanted > p.stock) {
      return Response.json({ error: "out_of_stock", name: p.name }, { status: 409 });
    }
  }
  const area = areaFor(cities, shipping.city, shipping.pincode);
  if (!area) return Response.json({ error: "invalid" }, { status: 400 });

  let coupon: { id: string; code: string; percent: number } | null = null;
  if (parsed.data.coupon) {
    const check = await checkCoupon(parsed.data.coupon);
    if (!check.ok) return Response.json({ error: "coupon", message: check.message }, { status: 409 });
    coupon = check;
  }

  const { discount, delivery, total } = totals(items, (slug) => bySlug.get(slug), coupon?.percent ?? 0);

  // Tax details for the order lines. Pack prices include GST, so each line is
  // split back into its taxable value and the tax.
  const { data: facts, error: factsError } = await admin
    .from("products")
    .select("id, hsn_code, gst_percent, mrp")
    .in("id", [...cans.keys()].map((slug) => bySlug.get(slug)!.id));
  if (factsError || !facts) {
    console.error("checkout: product tax details failed:", factsError?.message);
    return Response.json({ error: "server" }, { status: 500 });
  }
  const factOf = new Map(facts.map((f) => [f.id as string, f]));
  let discountLeft = discount;
  const lines = items.map((i, index) => {
    const p = bySlug.get(i.slug)!;
    const f = factOf.get(p.id)!;
    const rate = 1 + Number(f.gst_percent) / 100;
    const gross = i.qty * packPrice(p, i.pack);
    // The coupon is shared across lines by value; the last line takes the remainder.
    const off = index === items.length - 1 ? discountLeft : Math.min(discountLeft, Math.round((gross * (coupon?.percent ?? 0)) / 100));
    discountLeft -= off;
    const lineTotal = gross - off;
    const taxable = round2(lineTotal / rate);
    const label = p.packs.find((k) => k.cans === i.pack)!.label;
    return {
      product_id: p.id,
      pack_id: p.packs.find((k) => k.cans === i.pack)!.id,
      description: `${p.name}, ${label}${i.qty > 1 ? ` × ${i.qty}` : ""}`,
      cans: i.qty * i.pack,
      unit_price: round2(gross / rate / (i.qty * i.pack)),
      mrp: Number(f.mrp),
      hsn_code: f.hsn_code as string,
      gst_percent: Number(f.gst_percent),
      discount: round2(off / rate),
      taxable,
      tax: round2(lineTotal - taxable),
      total: lineTotal,
    };
  });

  let res: Response;
  try {
    res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: total * 100, // paise
        currency: "INR",
        receipt: `dunc_${Date.now()}`,
        // The delivery details also travel with the order, so they show up
        // in the Razorpay dashboard.
        notes: {
          name: shipping.name,
          phone: shipping.phone,
          email: shipping.email,
          address: [shipping.address1, shipping.address2].filter(Boolean).join(", ").slice(0, 250),
          city: shipping.city,
          pincode: shipping.pincode,
          items: describeItems(items, (slug) => bySlug.get(slug)!.name).slice(0, 250),
          coupon: coupon?.code ?? "",
          delivery_note: (shipping.notes ?? "").slice(0, 250),
        },
      }),
    });
  } catch {
    return Response.json({ error: "gateway" }, { status: 502 });
  }
  if (!res.ok) {
    return Response.json({ error: "gateway" }, { status: 502 });
  }
  const order = (await res.json()) as { id: string; amount: number; currency: string };

  // Save the customer and the order. Nothing has been paid yet, so a failure
  // here stops the checkout instead of taking money for an order we cannot see.
  const email = shipping.email.toLowerCase();
  const state = cities.find((c) => c.name === shipping.city)?.state ?? "";
  const address = {
    name: shipping.name,
    phone: shipping.phone,
    email,
    line1: shipping.address1,
    line2: shipping.address2 ?? "",
    city: shipping.city,
    state,
    pincode: shipping.pincode,
  };
  const known = await admin.from("customers").select("id").eq("kind", "d2c").eq("email", email).limit(1).maybeSingle();
  let customerId = known.data?.id as string | undefined;
  if (!customerId) {
    const made = await admin
      .from("customers")
      .insert({ kind: "d2c", name: address.name, email, phone: address.phone, line1: address.line1, line2: address.line2, city: address.city, state, pincode: address.pincode })
      .select("id")
      .single();
    if (made.error) console.error("checkout: customer insert failed:", made.error.message);
    customerId = made.data?.id;
  }
  const saved = await admin
    .from("orders")
    .insert({
      channel: "website",
      customer_id: customerId ?? null,
      bill_to: address,
      ship_to: address,
      warehouse_id: area.warehouseId,
      coupon_id: coupon?.id ?? null,
      coupon_code: coupon?.code ?? null,
      subtotal: round2(lines.reduce((n, l) => n + l.taxable, 0)),
      discount: round2(lines.reduce((n, l) => n + l.discount, 0)),
      delivery,
      tax: round2(lines.reduce((n, l) => n + l.tax, 0)),
      total,
      razorpay_order_id: order.id,
      notes: shipping.notes || null,
    })
    .select("id")
    .single();
  if (saved.error || !saved.data) {
    console.error("checkout: order insert failed:", saved.error?.message);
    return Response.json({ error: "server" }, { status: 500 });
  }
  const linesSaved = await admin.from("order_items").insert(lines.map((l) => ({ ...l, order_id: saved.data.id })));
  if (linesSaved.error) {
    console.error("checkout: order lines insert failed:", linesSaved.error.message);
    await admin.from("orders").delete().eq("id", saved.data.id);
    return Response.json({ error: "server" }, { status: 500 });
  }

  // Signed proof that this server issued this order id. The verify route
  // checks it, so it never has to trust an order id sent back by the browser.
  const token = createHmac("sha256", secret).update(`order:${order.id}`).digest("hex");

  return Response.json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId, // the key id is public by design
    token,
  });
}
