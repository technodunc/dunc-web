import "server-only";

import { DEFAULT_THRESHOLDS, type Thresholds } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

/** The stock rules from Settings, with the defaults for anything missing. */
export async function getThresholds(): Promise<Thresholds> {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", "thresholds").maybeSingle();
  const v = (data?.value ?? {}) as Partial<Record<keyof Thresholds, unknown>>;
  const pick = (k: keyof Thresholds) => (Number.isFinite(Number(v[k])) && v[k] !== null ? Number(v[k]) : DEFAULT_THRESHOLDS[k]);
  return {
    stock_age_days: pick("stock_age_days"),
    min_sale_days: pick("min_sale_days"),
    recall_months: pick("recall_months"),
    low_cans: pick("low_cans"),
  };
}
