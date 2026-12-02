import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { TAGS } from "@/lib/catalog";
import { createAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({
  orderId: z.string().min(1).max(64),
  token: z.string().regex(/^[0-9a-f]{64}$/),
  // "slug:cans,slug:cans", exactly as the order route issued it.
  stock: z.string().regex(/^[a-z0-9-]+:\d{1,4}(,[a-z0-9-]+:\d{1,4})*$/).max(2000),
  razorpay_payment_id: z.string().min(1).max(64),
  razorpay_signature: z.string().regex(/^[0-9a-f]{64}$/),
});

const same = (a: string, b: string) => {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Step 3 of a Razorpay payment: confirm the payment is genuine.
 * Razorpay signs "<order id>|<payment id>" with the key secret; the same
 * signature is rebuilt here and compared. Once it matches, the cans are
 * taken out of stock (once per payment, however often this is called).
 */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return Response.json({ error: "not_configured" }, { status: 503 });

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { orderId, token, stock, razorpay_payment_id, razorpay_signature } = parsed.data;

  // The order id and its stock list must be the ones this server issued.
  const issued = createHmac("sha256", secret).update(`order:${orderId}:${stock}`).digest("hex");
  if (!same(issued, token)) return Response.json({ error: "invalid" }, { status: 400 });

  const expected = createHmac("sha256", secret)
    .update(`${orderId}|${razorpay_payment_id}`)
    .digest("hex");
  if (!same(expected, razorpay_signature)) {
    return Response.json({ error: "signature" }, { status: 400 });
  }

  // The payment is genuine. A stock problem from here on must not fail the
  // customer's confirmation, so it is logged instead.
  const admin = createAdminClient();
  if (!admin) {
    console.warn("SUPABASE_SECRET_KEY is not set: stock was not reduced for", razorpay_payment_id);
  } else {
    const items = stock.split(",").map((line) => {
      const [slug, n] = line.split(":");
      return { slug, cans: Number(n) };
    });
    const { error } = await admin.rpc("decrement_stock", {
      p_payment_id: razorpay_payment_id,
      p_items: items,
    });
    if (error) console.error("decrement_stock failed:", error.message);
    else revalidateTag(TAGS.catalog, { expire: 0 });

    // Mark the order paid, once. The order id was issued by this server.
    const paid = await admin
      .from("orders")
      .update({
        status: "paid",
        razorpay_payment_id,
        paid_at: new Date().toISOString(),
      })
      .eq("razorpay_order_id", orderId)
      .eq("status", "pending");
    if (paid.error) console.error("orders update failed:", paid.error.message);
  }

  return Response.json({ ok: true, orderId, paymentId: razorpay_payment_id });
}
