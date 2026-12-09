import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export type CouponCheck =
  | { ok: true; id: string; code: string; percent: number }
  | { ok: false; message: string };

/** Today's date in India, the way coupon dates are stored. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/**
 * Whether a coupon code can be used right now. Coupons are not public data,
 * so this reads with the server key and gives back only the percentage.
 */
export async function checkCoupon(code: string): Promise<CouponCheck> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, message: "Coupons are not switched on yet." };
  const { data, error } = await admin
    .from("coupons")
    .select("id, code, percent, valid_from, valid_until, is_active, max_uses, used_count")
    .eq("code", code)
    .maybeSingle();
  if (error) {
    console.error("coupon lookup failed:", error.message);
    return { ok: false, message: "That code could not be checked. Try again." };
  }
  const day = today();
  // One message for unknown and switched-off codes, so codes cannot be guessed apart.
  if (!data || !data.is_active || data.valid_from > day) return { ok: false, message: "That code is not valid." };
  if (data.valid_until < day) return { ok: false, message: "That code has expired." };
  if (data.max_uses !== null && data.used_count >= data.max_uses) return { ok: false, message: "That code has been used up." };
  return { ok: true, id: data.id, code: data.code, percent: data.percent };
}
