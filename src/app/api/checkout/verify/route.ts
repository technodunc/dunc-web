import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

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
 * signature is rebuilt here and compared. Only fulfil an order after this
 * returns ok.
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
  return Response.json({ ok: true, orderId, paymentId: razorpay_payment_id });
}
