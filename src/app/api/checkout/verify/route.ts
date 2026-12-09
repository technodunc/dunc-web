import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { TAGS } from "@/lib/catalog";
import { createAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({
  orderId: z.string().min(1).max(64),
  token: z.string().regex(/^[0-9a-f]{64}$/),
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
 * signature is rebuilt here and compared. Once it matches, the payment is
 * recorded (once per payment, however often this is called) and the order is
 * confirmed, which takes its cans out of stock, earliest expiry first.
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
  const { orderId, token, razorpay_payment_id, razorpay_signature } = parsed.data;

  // The order id must be one this server issued.
  const issued = createHmac("sha256", secret).update(`order:${orderId}`).digest("hex");
  if (!same(issued, token)) return Response.json({ error: "invalid" }, { status: 400 });

  const expected = createHmac("sha256", secret)
    .update(`${orderId}|${razorpay_payment_id}`)
    .digest("hex");
  if (!same(expected, razorpay_signature)) {
    return Response.json({ error: "signature" }, { status: 400 });
  }

  // The payment is genuine. A bookkeeping problem from here on must not fail
  // the customer's confirmation, so it is logged and raised as an alert.
  const admin = createAdminClient();
  if (!admin) {
    console.warn("SUPABASE_SECRET_KEY is not set: the payment was not recorded for", razorpay_payment_id);
    return Response.json({ ok: true, orderId, paymentId: razorpay_payment_id });
  }
  const alert = async (title: string, body: string, link: string) => {
    const { error } = await admin.from("notifications").insert({
      kind: "payment_problem",
      severity: "danger",
      title,
      body,
      link,
      dedupe_key: `payment_problem:${razorpay_payment_id}`,
    });
    if (error && error.code !== "23505") console.error("payment alert failed:", error.message);
  };

  const { data: order, error: orderError } = await admin
    .from("orders")
    .select("id, number, total, status")
    .eq("razorpay_order_id", orderId)
    .maybeSingle();
  if (orderError || !order) {
    console.error("verify: order not found for", orderId, orderError?.message ?? "");
    await alert("A payment arrived for an order that is not saved", `Razorpay order ${orderId}, payment ${razorpay_payment_id}. Find it in the Razorpay dashboard.`, "/sales");
    return Response.json({ ok: true, orderId, paymentId: razorpay_payment_id });
  }

  const paid = await admin.from("payments").insert({
    order_id: order.id,
    method: "razorpay",
    amount: order.total,
    razorpay_payment_id,
  });
  // 23505: this payment is already recorded, so the rest has been done too.
  if (paid.error && paid.error.code !== "23505") console.error("verify: payment insert failed:", paid.error.message);
  if (!paid.error) {
    const marked = await admin.from("orders").update({ payment_status: "paid" }).eq("id", order.id);
    if (marked.error) console.error("verify: order update failed:", marked.error.message);
  }

  if (order.status === "pending") {
    const confirmed = await admin.rpc("confirm_order", { p_order: order.id });
    if (confirmed.error) {
      console.error("verify: confirm_order failed:", confirmed.error.message);
      await alert(
        `Paid order ${order.number} could not be confirmed`,
        `The payment is recorded but stock was not taken: ${confirmed.error.message.replace(/^[A-Z_]+:\s*/, "")} Open the order, sort out the stock, then confirm it.`,
        "/sales",
      );
    }
  }
  revalidateTag(TAGS.catalog, { expire: 0 });

  return Response.json({ ok: true, orderId, paymentId: razorpay_payment_id });
}
