import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Supabase client that uses the server's secret key and so bypasses row-level
 * security. Use it only for work no signed-in user can do: today that is
 * reducing stock after a confirmed payment. Returns null when the key is not
 * set, so callers can skip that work instead of failing.
 *
 * The key lives in SUPABASE_SECRET_KEY. Never give it a NEXT_PUBLIC_ name.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
