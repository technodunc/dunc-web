import { createHmac } from "node:crypto";
import { z } from "zod";
import { cartSchema, describeItems, shippingSchema, totals } from "@/lib/checkout";

const bodySchema = z.object({ items: cartSchema, shipping: shippingSchema });

/**
 * Step 1 of a Razorpay payment: create an order for the cart.
 *
 * The amount is worked out here from the product data, never taken from the
 * browser. Needs RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in the environment
 * (see .env.example). The secret stays on the server.
 */
export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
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
  const { total } = totals(items);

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
        // There is no order database yet, so the delivery details travel with
        // the order and show up in the Razorpay dashboard.
        notes: {
          name: shipping.name,
          phone: shipping.phone,
          email: shipping.email,
          address: [shipping.address1, shipping.address2].filter(Boolean).join(", ").slice(0, 250),
          city: shipping.city,
          pincode: shipping.pincode,
          items: describeItems(items).slice(0, 250),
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
