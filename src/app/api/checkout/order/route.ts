import { createHmac } from "node:crypto";
import { z } from "zod";
import { getCities, getProducts } from "@/lib/catalog";
import { cartSchema, describeItems, shippingSchema, totals } from "@/lib/checkout";
import { packPrice } from "@/lib/products";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Step 1 of a Razorpay payment: create an order for the cart.
 *
 * The amount is worked out here from the prices in the database, never taken
 * from the browser, and the cart is checked against the stock on hand. Needs RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in the environment
 * (see .env.example). The secret stays on the server.
 */
export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const [products, cities] = await Promise.all([getProducts(), getCities()]);
  const bodySchema = z.object({ items: cartSchema, shipping: shippingSchema(cities) });
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid", issues: parsed.error.issues }, { status: 400 });
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  const { items, shipping } = parsed.data;
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  // Cans wanted per flavour, checked against what is in stock.
  const cans = new Map<string, number>();
  for (const i of items) {
    if (!bySlug.has(i.slug)) {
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
  // "slug:cans,slug:cans". Signed below and sent back at verify time, so the
  // verify route knows what to take out of stock without trusting the browser.
  const stock = [...cans].map(([slug, n]) => `${slug}:${n}`).join(",");

  const { subtotal, delivery, total } = totals(items, (slug) => bySlug.get(slug)!.price);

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

  // Keep a record of the order. It stays "pending" until the payment is
  // verified. A failure here must not stop the customer paying, so it is
  // logged instead.
  const admin = createAdminClient();
  if (admin) {
    const { error } = await admin.from("orders").insert({
      razorpay_order_id: order.id,
      email: shipping.email.toLowerCase(),
      name: shipping.name,
      phone: shipping.phone,
      address: [shipping.address1, shipping.address2].filter(Boolean).join(", "),
      city: shipping.city,
      pincode: shipping.pincode,
      delivery_note: shipping.notes || null,
      items: items.map((i) => {
        const p = bySlug.get(i.slug)!;
        return {
          slug: i.slug,
          name: p.name,
          pack: i.pack,
          qty: i.qty,
          subscribe: i.subscribe,
          amount: i.qty * packPrice(p.price, i.pack, i.subscribe),
        };
      }),
      subtotal,
      delivery,
      total,
    });
    if (error) console.error("orders insert failed:", error.message);
  }

  // Signed proof that this server issued this order id. The verify route
  // checks it, so it never has to trust an order id sent back by the browser.
  const token = createHmac("sha256", secret).update(`order:${order.id}:${stock}`).digest("hex");

  return Response.json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId, // the key id is public by design
    token,
    stock,
  });
}
