import { couponCodeSchema } from "@/lib/checkout";
import { checkCoupon } from "@/lib/coupons";

/** Checks a coupon code typed at checkout. The order route checks it again. */
export async function POST(req: Request) {
  let json: { code?: unknown };
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const code = couponCodeSchema.safeParse(json?.code);
  if (!code.success) return Response.json({ error: "invalid", message: "That code is not valid." }, { status: 400 });
  const result = await checkCoupon(code.data);
  if (!result.ok) return Response.json({ error: "invalid", message: result.message }, { status: 404 });
  return Response.json({ code: result.code, percent: result.percent });
}
