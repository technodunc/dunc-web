"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

// Supabase client for Client Components. Sessions live in cookies, so the
// server client sees the same signed-in user.
export function createClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key);
}
